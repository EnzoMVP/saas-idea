import { describe, expect, it } from "vitest";
import { ledgerDelta } from "./credits";
import {
  dueTrialReminder,
  isStoreReadyForTrial,
  isTrialInviteOpen,
  TRIAL_CREDITS,
  TRIAL_DAYS,
  TRIAL_INVITE_DAYS,
  type TrialInviteFacts,
  trialCreditsToRemove,
  trialDaysLeft,
  trialEnd,
  trialInviteExpiry,
  trialInviteStatus,
} from "./trial";

const DAY = 86_400_000;
const t0 = new Date("2026-12-01T12:00:00Z");
const at = (days: number) => new Date(t0.getTime() + days * DAY);

const invite = (over: Partial<TrialInviteFacts> = {}): TrialInviteFacts => ({
  expiresAt: trialInviteExpiry(t0),
  claimedAt: null,
  startedAt: null,
  endsAt: null,
  revokedAt: null,
  ...over,
});

describe("regras do mês grátis", () => {
  it("30 dias, 80 créditos (Popular), 7 dias para a loja ficar pronta", () => {
    expect(TRIAL_DAYS).toBe(30);
    expect(TRIAL_CREDITS).toBe(80);
    expect(TRIAL_INVITE_DAYS).toBe(7);
    expect(trialInviteExpiry(t0)).toEqual(at(7));
    expect(trialEnd(at(2))).toEqual(at(32));
  });

  it("créditos do convite entram e saem do saldo", () => {
    expect(ledgerDelta("trial_credit", 80)).toEqual({
      balanceDelta: 80,
      reservedDelta: 0,
    });
    expect(ledgerDelta("trial_expired", 30)).toEqual({
      balanceDelta: -30,
      reservedDelta: 0,
    });
  });
});

describe("trialInviteStatus", () => {
  it("enviado → montando → no mês grátis → acabou", () => {
    expect(trialInviteStatus(invite(), at(1), false)).toBe("sent");
    const claimed = invite({ claimedAt: at(1) });
    expect(trialInviteStatus(claimed, at(2), false)).toBe("setting_up");
    const started = { ...claimed, startedAt: at(3), endsAt: trialEnd(at(3)) };
    expect(trialInviteStatus(started, at(20), false)).toBe("trial");
    expect(trialInviteStatus(started, at(33), false)).toBe("ended");
  });

  it("depois de começar, o prazo de 7 dias não importa mais", () => {
    const started = invite({
      claimedAt: at(1),
      startedAt: at(6),
      endsAt: trialEnd(at(6)),
    });
    expect(trialInviteStatus(started, at(10), false)).toBe("trial");
  });

  it("vence se a loja não ficar pronta em 7 dias (usado ou não)", () => {
    expect(trialInviteStatus(invite(), at(7), false)).toBe("expired");
    expect(trialInviteStatus(invite({ claimedAt: at(1) }), at(8), false)).toBe(
      "expired",
    );
  });

  it("cancelado pelo dono", () => {
    expect(trialInviteStatus(invite({ revokedAt: at(1) }), at(2), false)).toBe(
      "revoked",
    );
  });

  it("assinou: durante, depois do mês grátis ou antes de começar", () => {
    const started = invite({
      claimedAt: at(1),
      startedAt: at(2),
      endsAt: trialEnd(at(2)),
    });
    expect(trialInviteStatus(started, at(10), true)).toBe("subscribed");
    expect(trialInviteStatus(started, at(40), true)).toBe("subscribed");
    expect(trialInviteStatus(invite({ claimedAt: at(1) }), at(9), true)).toBe(
      "subscribed",
    );
    // Ninguém usou o link: assinatura de outra pessoa não conta.
    expect(trialInviteStatus(invite(), at(1), true)).toBe("sent");
  });
});

describe("isTrialInviteOpen", () => {
  it("só antes do prazo, sem cancelar e sem ter começado", () => {
    expect(isTrialInviteOpen(invite(), at(6.9))).toBe(true);
    expect(isTrialInviteOpen(invite(), at(7))).toBe(false);
    expect(isTrialInviteOpen(invite({ revokedAt: at(1) }), at(2))).toBe(false);
    expect(isTrialInviteOpen(invite({ startedAt: at(1) }), at(2))).toBe(false);
  });
});

describe("isStoreReadyForTrial", () => {
  it("precisa de produto e do fim do tutorial ou da etapa Loja no ar", () => {
    const ready = (
      hasProduct: boolean,
      publishedDone: boolean,
      tourCompleted: boolean,
    ) => isStoreReadyForTrial({ hasProduct, publishedDone, tourCompleted });
    expect(ready(true, true, false)).toBe(true);
    expect(ready(true, false, true)).toBe(true);
    expect(ready(true, false, false)).toBe(false);
    expect(ready(false, true, true)).toBe(false);
  });
});

describe("trialDaysLeft", () => {
  it("arredonda para cima e não fica negativo", () => {
    const end = at(30);
    expect(trialDaysLeft(end, t0)).toBe(30);
    expect(trialDaysLeft(end, at(29.5))).toBe(1);
    expect(trialDaysLeft(end, at(30))).toBe(0);
    expect(trialDaysLeft(end, at(31))).toBe(0);
  });
});

describe("dueTrialReminder", () => {
  const end = at(30);
  it("uma semana antes e no último dia, cada um uma vez", () => {
    expect(dueTrialReminder(end, 0, at(22))).toBeNull();
    expect(dueTrialReminder(end, 0, at(23))).toBe(1);
    expect(dueTrialReminder(end, 1, at(25))).toBeNull();
    expect(dueTrialReminder(end, 1, at(29))).toBe(2);
    expect(dueTrialReminder(end, 2, at(29.5))).toBeNull();
  });
  it("worker parado: só o mais recente; depois do fim, nada", () => {
    expect(dueTrialReminder(end, 0, at(29.2))).toBe(2);
    expect(dueTrialReminder(end, 0, at(30))).toBeNull();
  });
});

describe("trialCreditsToRemove", () => {
  it("tira o que sobrou, no máximo os créditos do convite", () => {
    expect(trialCreditsToRemove(30, 80)).toBe(30);
    expect(trialCreditsToRemove(120, 80)).toBe(80);
    expect(trialCreditsToRemove(0, 80)).toBe(0);
    expect(trialCreditsToRemove(-2, 80)).toBe(0);
  });
});
