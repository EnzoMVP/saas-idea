import { describe, expect, it } from "vitest";
import {
  AUTO_RENEW_CYCLE_STATUSES,
  AUTO_RENEW_NOTICE_HOURS,
  AUTO_RENEW_OPT_IN_DEFAULT,
  type AutoRenewSettingsState,
  autoRenewCycleOutcome,
  autoRenewThreshold,
  canTransitionAutoRenewCycle,
  decideAutoRenewTick,
  isAutoRenewReady,
  isOpenAutoRenewCycle,
  showAutoRenewOptInAtCheckout,
} from "./auto-renew";
import { CREDIT_PACKS } from "./index";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-11-06T12:00:00Z");
const popular = { credits: 80 };
const ready: AutoRenewSettingsState = {
  enabled: true,
  hasCard: true,
  pack: popular,
};

describe("autoRenewThreshold", () => {
  it("é 10% do pacote, arredondado para cima, com mínimo de 5", () => {
    expect(autoRenewThreshold({ credits: 30 })).toBe(5);
    expect(autoRenewThreshold({ credits: 50 })).toBe(5);
    expect(autoRenewThreshold({ credits: 51 })).toBe(6);
    expect(autoRenewThreshold({ credits: 80 })).toBe(8);
    expect(autoRenewThreshold({ credits: 400 })).toBe(40);
    expect(autoRenewThreshold({ credits: 1 })).toBe(5);
  });

  it("vale para todos os pacotes à venda", () => {
    expect(CREDIT_PACKS.map((p) => autoRenewThreshold(p))).toEqual([5, 8, 40]);
  });
});

describe("isAutoRenewReady", () => {
  it("exige ligada, cartão e pacote", () => {
    expect(isAutoRenewReady(ready)).toBe(true);
    expect(isAutoRenewReady({ ...ready, enabled: false })).toBe(false);
    expect(isAutoRenewReady({ ...ready, hasCard: false })).toBe(false);
    expect(isAutoRenewReady({ ...ready, pack: null })).toBe(false);
  });
});

describe("decideAutoRenewTick sem ciclo aberto", () => {
  it("avisa quando o disponível chega ao limiar, com cobrança 24 h depois", () => {
    const tick = decideAutoRenewTick({
      settings: ready,
      available: 8,
      openCycle: null,
      now,
    });
    expect(tick).toEqual({
      action: "notify",
      chargeAfter: new Date(now.getTime() + AUTO_RENEW_NOTICE_HOURS * HOUR),
    });
    expect(AUTO_RENEW_NOTICE_HOURS).toBe(24);
  });

  it("avisa também com saldo zero", () => {
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 0,
        openCycle: null,
        now,
      }).action,
    ).toBe("notify");
  });

  it("não faz nada acima do limiar", () => {
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 9,
        openCycle: null,
        now,
      }),
    ).toEqual({ action: "none" });
  });

  it("não faz nada se desligada, sem cartão ou sem pacote", () => {
    for (const settings of [
      { ...ready, enabled: false },
      { ...ready, hasCard: false },
      { ...ready, pack: null },
    ])
      expect(
        decideAutoRenewTick({ settings, available: 0, openCycle: null, now }),
      ).toEqual({ action: "none" });
  });

  it("respeita uma antecedência configurada", () => {
    const tick = decideAutoRenewTick({
      settings: ready,
      available: 1,
      openCycle: null,
      now,
      noticeHours: 48,
    });
    expect(tick).toEqual({
      action: "notify",
      chargeAfter: new Date(now.getTime() + 48 * HOUR),
    });
  });
});

describe("decideAutoRenewTick com ciclo avisado", () => {
  const sent = new Date(now.getTime() - 25 * HOUR);
  const due = {
    status: "notified" as const,
    notifiedAt: sent,
    noticeSentAt: sent,
    chargeAfter: new Date(now.getTime() - 1),
  };
  const notYet = {
    status: "notified" as const,
    notifiedAt: new Date(now.getTime() - 23 * HOUR),
    noticeSentAt: new Date(now.getTime() - 23 * HOUR),
    chargeAfter: new Date(now.getTime() + HOUR),
  };

  it("nunca cobra antes do prazo do aviso", () => {
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 0,
        openCycle: notYet,
        now,
      }),
    ).toEqual({ action: "none" });
  });

  it("cobra exatamente no prazo", () => {
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 3,
        openCycle: {
          status: "notified",
          notifiedAt: new Date(now.getTime() - 24 * HOUR),
          noticeSentAt: new Date(now.getTime() - 24 * HOUR),
          chargeAfter: now,
        },
        now,
      }),
    ).toEqual({ action: "charge" });
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 3,
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "charge" });
  });

  it("conta as 24 h a partir do aviso entregue, não da abertura do ciclo", () => {
    // Ciclo aberto há 30 h, mas o e-mail só saiu há 2 h.
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 0,
        openCycle: {
          status: "notified",
          notifiedAt: new Date(now.getTime() - 30 * HOUR),
          noticeSentAt: new Date(now.getTime() - 2 * HOUR),
          chargeAfter: new Date(now.getTime() - 6 * HOUR),
        },
        now,
      }),
    ).toEqual({ action: "none" });
  });

  it("aviso que não saiu: espera 1 h, depois reenvia e o prazo recomeça", () => {
    const pending = {
      status: "notified" as const,
      notifiedAt: new Date(now.getTime() - 59 * 60 * 1000),
      noticeSentAt: null,
      chargeAfter: new Date(now.getTime() - 1),
    };
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 0,
        openCycle: pending,
        now,
      }),
    ).toEqual({ action: "none" });
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 0,
        openCycle: { ...pending, notifiedAt: new Date(now.getTime() - HOUR) },
        now,
      }),
    ).toEqual({
      action: "renotify",
      chargeAfter: new Date(now.getTime() + 24 * HOUR),
    });
  });

  it("nunca cobra sem aviso entregue, por mais vencido que esteja", () => {
    const tick = decideAutoRenewTick({
      settings: ready,
      available: 0,
      openCycle: {
        status: "notified",
        notifiedAt: new Date(now.getTime() - 100 * HOUR),
        noticeSentAt: null,
        chargeAfter: new Date(now.getTime() - 76 * HOUR),
      },
      now,
    });
    expect(tick.action).not.toBe("charge");
  });

  it("não cobra se a vendedora desligou (mesmo antes do prazo)", () => {
    for (const openCycle of [due, notYet])
      expect(
        decideAutoRenewTick({
          settings: { ...ready, enabled: false },
          available: 0,
          openCycle,
          now,
        }),
      ).toEqual({ action: "skip", reason: "disabled" });
  });

  it("não cobra sem pacote", () => {
    expect(
      decideAutoRenewTick({
        settings: { ...ready, pack: null },
        available: 0,
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "skip", reason: "disabled" });
  });

  it("não cobra se o cartão foi removido", () => {
    expect(
      decideAutoRenewTick({
        settings: { ...ready, hasCard: false },
        available: 0,
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "skip", reason: "no_card" });
  });

  it("não cobra se o saldo voltou a subir (compra manual, ajuste, pedido recusado)", () => {
    expect(
      decideAutoRenewTick({
        settings: ready,
        available: 9,
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "skip", reason: "balance_recovered" });
  });

  it("usa o limiar do pacote escolhido no momento da cobrança", () => {
    // Trocou para o Escala (limiar 40): 30 disponíveis continua "perto do fim".
    expect(
      decideAutoRenewTick({
        settings: { ...ready, pack: { credits: 400 } },
        available: 30,
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "charge" });
  });
});

describe("decideAutoRenewTick com cobrança em andamento", () => {
  it("espera o provedor, sem cobrar de novo nem pular", () => {
    const charging = {
      status: "charging" as const,
      notifiedAt: now,
      noticeSentAt: now,
      chargeAfter: now,
    };
    for (const settings of [ready, { ...ready, enabled: false }])
      for (const available of [0, 100])
        expect(
          decideAutoRenewTick({
            settings,
            available,
            openCycle: charging,
            now,
          }),
        ).toEqual({ action: "none" });
  });
});

describe("ciclo de renovação", () => {
  it("transições permitidas", () => {
    expect(canTransitionAutoRenewCycle("notified", "charging")).toBe(true);
    expect(canTransitionAutoRenewCycle("notified", "skipped")).toBe(true);
    expect(canTransitionAutoRenewCycle("charging", "succeeded")).toBe(true);
    expect(canTransitionAutoRenewCycle("charging", "failed")).toBe(true);
  });

  it("nada volta para cobrança e estados finais não mudam", () => {
    expect(canTransitionAutoRenewCycle("charging", "notified")).toBe(false);
    expect(canTransitionAutoRenewCycle("charging", "skipped")).toBe(false);
    expect(canTransitionAutoRenewCycle("notified", "succeeded")).toBe(false);
    for (const end of ["succeeded", "failed", "skipped"] as const)
      for (const to of AUTO_RENEW_CYCLE_STATUSES)
        expect(canTransitionAutoRenewCycle(end, to)).toBe(false);
  });

  it("abertos = avisado e cobrando", () => {
    expect(AUTO_RENEW_CYCLE_STATUSES.filter(isOpenAutoRenewCycle)).toEqual([
      "notified",
      "charging",
    ]);
  });

  it("resultado do pagamento", () => {
    expect(autoRenewCycleOutcome("approved")).toBe("succeeded");
    expect(autoRenewCycleOutcome("refunded")).toBe("succeeded");
    expect(autoRenewCycleOutcome("rejected")).toBe("failed");
    expect(autoRenewCycleOutcome("cancelled")).toBe("failed");
    expect(autoRenewCycleOutcome("pending")).toBeNull();
  });
});

describe("opção no checkout", () => {
  it("aparece só na primeira compra, já marcada", () => {
    expect(showAutoRenewOptInAtCheckout(0)).toBe(true);
    expect(showAutoRenewOptInAtCheckout(1)).toBe(false);
    expect(AUTO_RENEW_OPT_IN_DEFAULT).toBe(true);
  });
});
