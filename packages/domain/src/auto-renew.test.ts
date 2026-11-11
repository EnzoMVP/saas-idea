import { describe, expect, it } from "vitest";
import {
  AUTO_RENEW_CYCLE_STATUSES,
  AUTO_RENEW_NOTICE_HOURS,
  AUTO_RENEW_NOTICE_LEAD_HOURS,
  type AutoRenewSettingsState,
  addOneMonth,
  autoRenewCycleOutcome,
  autoRenewDueAt,
  canTransitionAutoRenewCycle,
  decideAutoRenewTick,
  isAutoRenewReady,
  isOpenAutoRenewCycle,
  periodEndAfterCharge,
  planChangeKind,
  reactivationNeedsCharge,
  subscriptionState,
} from "./auto-renew";
import { CREDIT_PACKS } from "./index";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-11-06T12:00:00Z");
const popular = { credits: 80 };
/** Vence daqui a 10 dias. */
const periodEnd = new Date(now.getTime() + 240 * HOUR);
const ready: AutoRenewSettingsState = {
  enabled: true,
  hasCard: true,
  pack: popular,
  periodEnd,
};
const utc = (s: string) => new Date(`${s}Z`);

describe("addOneMonth", () => {
  it.each([
    ["2026-01-15T10:30:00", "2026-02-15T10:30:00"],
    ["2026-11-06T12:00:00", "2026-12-06T12:00:00"],
    ["2026-12-20T03:00:00", "2027-01-20T03:00:00"], // vira o ano
    ["2026-01-31T09:00:00", "2026-02-28T09:00:00"], // fevereiro curto
    ["2028-01-31T09:00:00", "2028-02-29T09:00:00"], // ano bissexto
    ["2026-03-31T00:00:00", "2026-04-30T00:00:00"], // abril tem 30
    ["2026-05-31T23:59:59", "2026-06-30T23:59:59"],
    ["2026-08-31T12:00:00", "2026-09-30T12:00:00"],
    ["2026-10-31T12:00:00", "2026-11-30T12:00:00"],
    ["2026-02-28T12:00:00", "2026-03-28T12:00:00"],
    ["2026-01-30T12:00:00", "2026-02-28T12:00:00"],
    ["2026-01-29T12:00:00", "2026-02-28T12:00:00"],
    ["2028-01-29T12:00:00", "2028-02-29T12:00:00"],
  ])("%s → %s", (from, to) => {
    expect(addOneMonth(utc(from)).toISOString()).toBe(utc(to).toISOString());
  });

  it("mantém os milissegundos e não altera a data recebida", () => {
    const d = new Date("2026-07-10T08:15:30.123Z");
    expect(addOneMonth(d).toISOString()).toBe("2026-08-10T08:15:30.123Z");
    expect(d.toISOString()).toBe("2026-07-10T08:15:30.123Z");
  });

  it("12 meses seguidos voltam ao mesmo dia do ano seguinte (quando o dia existe em todos)", () => {
    let d = utc("2026-01-28T12:00:00");
    for (let i = 0; i < 12; i++) d = addOneMonth(d);
    expect(d.toISOString()).toBe(utc("2027-01-28T12:00:00").toISOString());
  });
});

describe("periodEndAfterCharge", () => {
  const prev = utc("2026-11-10T12:00:00");

  it("mensalidade: conta do vencimento anterior (não anda com o atraso de minutos)", () => {
    expect(
      periodEndAfterCharge({
        kind: "renewal",
        previousPeriodEnd: prev,
        paidAt: utc("2026-11-10T12:20:00"),
      }).toISOString(),
    ).toBe(utc("2026-12-10T12:00:00").toISOString());
  });

  it("mensalidade muito atrasada: conta de agora", () => {
    expect(
      periodEndAfterCharge({
        kind: "renewal",
        previousPeriodEnd: utc("2026-09-10T12:00:00"),
        paidAt: utc("2026-11-12T08:00:00"),
      }).toISOString(),
    ).toBe(utc("2026-12-12T08:00:00").toISOString());
  });

  it("início, troca para plano maior ou reativação: um mês a partir do pagamento", () => {
    expect(
      periodEndAfterCharge({
        kind: "start",
        previousPeriodEnd: prev,
        paidAt: utc("2026-11-03T15:00:00"),
      }).toISOString(),
    ).toBe(utc("2026-12-03T15:00:00").toISOString());
    expect(
      periodEndAfterCharge({
        kind: "start",
        previousPeriodEnd: null,
        paidAt: utc("2026-01-31T15:00:00"),
      }).toISOString(),
    ).toBe(utc("2026-02-28T15:00:00").toISOString());
  });

  it("mensalidade sem vencimento anterior: conta de agora", () => {
    expect(
      periodEndAfterCharge({
        kind: "renewal",
        previousPeriodEnd: null,
        paidAt: utc("2026-11-10T12:00:00"),
      }).toISOString(),
    ).toBe(utc("2026-12-10T12:00:00").toISOString());
  });
});

describe("isAutoRenewReady", () => {
  it("exige plano ativo, cartão, plano válido e vencimento", () => {
    expect(isAutoRenewReady(ready)).toBe(true);
    expect(isAutoRenewReady({ ...ready, enabled: false })).toBe(false);
    expect(isAutoRenewReady({ ...ready, hasCard: false })).toBe(false);
    expect(isAutoRenewReady({ ...ready, pack: null })).toBe(false);
    expect(isAutoRenewReady({ ...ready, periodEnd: null })).toBe(false);
  });
});

describe("decideAutoRenewTick sem ciclo aberto", () => {
  it("avisa 72 h antes do vencimento, com cobrança no vencimento", () => {
    expect(AUTO_RENEW_NOTICE_LEAD_HOURS).toBe(72);
    const end = new Date(now.getTime() + 72 * HOUR);
    expect(
      decideAutoRenewTick({
        settings: { ...ready, periodEnd: end },
        openCycle: null,
        now,
      }),
    ).toEqual({ action: "notify", chargeAfter: end });
  });

  it("não avisa antes disso", () => {
    expect(
      decideAutoRenewTick({
        settings: {
          ...ready,
          periodEnd: new Date(now.getTime() + 72 * HOUR + 1),
        },
        openCycle: null,
        now,
      }),
    ).toEqual({ action: "none" });
    expect(
      decideAutoRenewTick({ settings: ready, openCycle: null, now }),
    ).toEqual({ action: "none" });
  });

  it("vencimento muito perto (ou passado): a cobrança fica para 24 h depois do aviso", () => {
    expect(AUTO_RENEW_NOTICE_HOURS).toBe(24);
    for (const end of [
      new Date(now.getTime() + 2 * HOUR),
      new Date(now.getTime() - 5 * HOUR),
    ])
      expect(
        decideAutoRenewTick({
          settings: { ...ready, periodEnd: end },
          openCycle: null,
          now,
        }),
      ).toEqual({
        action: "notify",
        chargeAfter: new Date(now.getTime() + 24 * HOUR),
      });
  });

  it("o saldo não importa: avisa mesmo com muitos créditos sobrando", () => {
    expect(
      decideAutoRenewTick({
        settings: { ...ready, periodEnd: new Date(now.getTime() + HOUR * 48) },
        openCycle: null,
        now,
      }).action,
    ).toBe("notify");
  });

  it("não faz nada se cancelado, sem cartão, sem plano ou sem vencimento", () => {
    const soon = new Date(now.getTime() + HOUR);
    for (const settings of [
      { ...ready, periodEnd: soon, enabled: false },
      { ...ready, periodEnd: soon, hasCard: false },
      { ...ready, periodEnd: soon, pack: null },
      { ...ready, periodEnd: null },
    ])
      expect(decideAutoRenewTick({ settings, openCycle: null, now })).toEqual({
        action: "none",
      });
  });

  it("respeita antecedências configuradas", () => {
    const end = new Date(now.getTime() + 100 * HOUR);
    expect(
      decideAutoRenewTick({
        settings: { ...ready, periodEnd: end },
        openCycle: null,
        now,
        leadHours: 120,
        noticeHours: 48,
      }),
    ).toEqual({ action: "notify", chargeAfter: end });
  });
});

describe("autoRenewDueAt", () => {
  it("é o maior entre o vencimento e 24 h depois do aviso", () => {
    const notice = now;
    expect(autoRenewDueAt(new Date(now.getTime() + 72 * HOUR), notice)).toEqual(
      new Date(now.getTime() + 72 * HOUR),
    );
    expect(autoRenewDueAt(new Date(now.getTime() + HOUR), notice)).toEqual(
      new Date(now.getTime() + 24 * HOUR),
    );
  });
});

describe("decideAutoRenewTick com ciclo avisado", () => {
  const sent = new Date(now.getTime() - 72 * HOUR);
  const vencido = { ...ready, periodEnd: new Date(now.getTime() - 1) };
  const due = {
    status: "notified" as const,
    notifiedAt: sent,
    noticeSentAt: sent,
    chargeAfter: new Date(now.getTime() - 1),
  };

  it("cobra no vencimento", () => {
    expect(
      decideAutoRenewTick({ settings: vencido, openCycle: due, now }),
    ).toEqual({ action: "charge" });
    expect(
      decideAutoRenewTick({
        settings: { ...ready, periodEnd: now },
        openCycle: { ...due, chargeAfter: now },
        now,
      }),
    ).toEqual({ action: "charge" });
  });

  it("nunca cobra antes do vencimento", () => {
    expect(
      decideAutoRenewTick({
        settings: { ...ready, periodEnd: new Date(now.getTime() + 1) },
        openCycle: { ...due, chargeAfter: new Date(now.getTime() + 1) },
        now,
      }),
    ).toEqual({ action: "none" });
  });

  it("conta as 24 h a partir do aviso entregue, não da abertura do ciclo", () => {
    // Ciclo aberto há 80 h, mas o e-mail só saiu há 2 h: espera mais 22 h mesmo já vencido.
    expect(
      decideAutoRenewTick({
        settings: vencido,
        openCycle: {
          status: "notified",
          notifiedAt: new Date(now.getTime() - 80 * HOUR),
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
      decideAutoRenewTick({ settings: vencido, openCycle: pending, now }),
    ).toEqual({ action: "none" });
    expect(
      decideAutoRenewTick({
        settings: vencido,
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
      settings: vencido,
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

  it("não cobra se a vendedora cancelou o plano", () => {
    expect(
      decideAutoRenewTick({
        settings: { ...vencido, enabled: false },
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "skip", reason: "disabled" });
  });

  it("não cobra sem plano ou sem vencimento", () => {
    for (const settings of [
      { ...vencido, pack: null },
      { ...vencido, periodEnd: null },
    ])
      expect(decideAutoRenewTick({ settings, openCycle: due, now })).toEqual({
        action: "skip",
        reason: "disabled",
      });
  });

  it("não cobra se o cartão foi removido", () => {
    expect(
      decideAutoRenewTick({
        settings: { ...vencido, hasCard: false },
        openCycle: due,
        now,
      }),
    ).toEqual({ action: "skip", reason: "no_card" });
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
      expect(
        decideAutoRenewTick({ settings, openCycle: charging, now }),
      ).toEqual({ action: "none" });
  });
});

describe("ciclo da mensalidade", () => {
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

describe("planChangeKind", () => {
  const [inicial, popularPack, escala] = CREDIT_PACKS as [
    (typeof CREDIT_PACKS)[number],
    (typeof CREDIT_PACKS)[number],
    (typeof CREDIT_PACKS)[number],
  ];

  it("plano mais caro é na hora; mais barato, no próximo vencimento", () => {
    expect(planChangeKind(inicial, popularPack)).toBe("upgrade");
    expect(planChangeKind(inicial, escala)).toBe("upgrade");
    expect(planChangeKind(popularPack, escala)).toBe("upgrade");
    expect(planChangeKind(escala, inicial)).toBe("downgrade");
    expect(planChangeKind(popularPack, inicial)).toBe("downgrade");
    expect(planChangeKind(escala, popularPack)).toBe("downgrade");
  });

  it("mesmo plano não muda nada; sem plano, qualquer um começa na hora", () => {
    for (const p of CREDIT_PACKS) {
      expect(planChangeKind(p, p)).toBe("same");
      expect(planChangeKind(null, p)).toBe("upgrade");
    }
  });
});

describe("subscriptionState", () => {
  const base = {
    enabled: true,
    hasCard: true,
    periodEnd,
    disabledReason: null,
  } as const;

  it("ativo, sem cartão, cancelado, recusado e nunca assinou", () => {
    expect(subscriptionState(base)).toBe("active");
    expect(subscriptionState({ ...base, hasCard: false })).toBe("needs_card");
    expect(subscriptionState({ ...base, enabled: false })).toBe("cancelled");
    expect(
      subscriptionState({
        ...base,
        enabled: false,
        disabledReason: "charge_failed",
      }),
    ).toBe("failed");
    expect(subscriptionState(null)).toBe("none");
    expect(subscriptionState({ ...base, periodEnd: null })).toBe("none");
  });
});

describe("reactivationNeedsCharge", () => {
  it("dentro do mês pago só religa; vencido (ou sem mês), cobra na hora", () => {
    expect(reactivationNeedsCharge(new Date(now.getTime() + 1), now)).toBe(
      false,
    );
    expect(reactivationNeedsCharge(now, now)).toBe(true);
    expect(reactivationNeedsCharge(new Date(now.getTime() - HOUR), now)).toBe(
      true,
    );
    expect(reactivationNeedsCharge(null, now)).toBe(true);
  });
});
