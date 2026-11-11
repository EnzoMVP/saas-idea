import { describe, expect, it } from "vitest";
import { findCreditPack } from "./index";
import {
  addMonths,
  addOneMonth,
  hasActiveSubscription,
  isLiveSubscription,
  MIN_CHARGE_CENTS,
  mapInvoiceStatus,
  mapPaymentStatus,
  mapPreapprovalStatus,
  packForAmount,
  planChangeKind,
  quoteUpgrade,
  subscriptionAfterCharge,
  subscriptionView,
} from "./subscription";

const d = (iso: string) => new Date(iso);
const p30 = findCreditPack("p30");
const p80 = findCreditPack("p80");
const p400 = findCreditPack("p400");
if (!p30 || !p80 || !p400) throw new Error("planos");

describe("addOneMonth / addMonths", () => {
  it("mesmo dia do mês seguinte, mesmo horário", () => {
    expect(addOneMonth(d("2026-11-11T18:39:00Z")).toISOString()).toBe(
      "2026-12-11T18:39:00.000Z",
    );
  });
  it("vira o ano", () => {
    expect(addOneMonth(d("2026-12-15T00:00:00Z")).toISOString()).toBe(
      "2027-01-15T00:00:00.000Z",
    );
  });
  it("31/01 → último dia de fevereiro (ano comum e bissexto)", () => {
    expect(addOneMonth(d("2027-01-31T10:00:00Z")).toISOString()).toBe(
      "2027-02-28T10:00:00.000Z",
    );
    expect(addOneMonth(d("2028-01-31T10:00:00Z")).toISOString()).toBe(
      "2028-02-29T10:00:00.000Z",
    );
  });
  it("31/03 → 30/04", () => {
    expect(addOneMonth(d("2027-03-31T10:00:00Z")).toISOString()).toBe(
      "2027-04-30T10:00:00.000Z",
    );
  });
  it("um mês para trás (início do mês pago)", () => {
    expect(addMonths(d("2027-03-31T10:00:00Z"), -1).toISOString()).toBe(
      "2027-02-28T10:00:00.000Z",
    );
    expect(addMonths(d("2027-01-15T10:00:00Z"), -1).toISOString()).toBe(
      "2026-12-15T10:00:00.000Z",
    );
  });
});

describe("planChangeKind", () => {
  it("compara pelo preço", () => {
    expect(planChangeKind(p30, p80)).toBe("upgrade");
    expect(planChangeKind(p400, p80)).toBe("downgrade");
    expect(planChangeKind(p80, p80)).toBe("same");
    expect(planChangeKind(null, p30)).toBe("upgrade");
  });
});

describe("quoteUpgrade", () => {
  const periodEnd = d("2026-12-11T12:00:00Z"); // mês pago: 11/11 → 11/12 (30 dias)
  it("metade do mês: metade da diferença de preço, diferença inteira de créditos", () => {
    const q = quoteUpgrade({
      current: p80,
      next: p400,
      periodEnd,
      now: d("2026-11-26T12:00:00Z"),
    });
    expect(q.remainingFraction).toBeCloseTo(0.5, 10);
    expect(q.amountCents).toBe(Math.round((59900 - 15990) / 2)); // 21955
    expect(q.credits).toBe(320);
  });
  it("logo depois de pagar: a diferença inteira", () => {
    const q = quoteUpgrade({
      current: p30,
      next: p80,
      periodEnd,
      now: d("2026-11-11T12:00:00Z"),
    });
    expect(q.remainingFraction).toBe(1);
    expect(q.amountCents).toBe(7000);
    expect(q.credits).toBe(50);
  });
  it("quase no vencimento: cobra o mínimo", () => {
    const q = quoteUpgrade({
      current: p30,
      next: p80,
      periodEnd,
      now: d("2026-12-11T11:59:00Z"),
    });
    expect(q.amountCents).toBe(MIN_CHARGE_CENTS);
    expect(q.credits).toBe(50);
  });
  it("sem vencimento ou vencido: diferença inteira", () => {
    expect(
      quoteUpgrade({ current: p30, next: p80, periodEnd: null, now: periodEnd })
        .amountCents,
    ).toBe(7000);
    expect(
      quoteUpgrade({
        current: p30,
        next: p80,
        periodEnd,
        now: d("2026-12-20T00:00:00Z"),
      }).amountCents,
    ).toBe(7000);
  });
  it("recusa plano igual ou mais barato", () => {
    expect(() =>
      quoteUpgrade({ current: p80, next: p30, periodEnd, now: periodEnd }),
    ).toThrow();
    expect(() =>
      quoteUpgrade({ current: p80, next: p80, periodEnd, now: periodEnd }),
    ).toThrow();
  });
});

describe("packForAmount", () => {
  it("acha o plano pelo valor cobrado", () => {
    expect(packForAmount(15990)?.key).toBe("p80");
    expect(packForAmount(59900)?.key).toBe("p400");
    expect(packForAmount(12345)).toBeNull();
  });
});

describe("status do Mercado Pago", () => {
  it("assinatura", () => {
    expect(mapPreapprovalStatus("authorized")).toBe("authorized");
    expect(mapPreapprovalStatus("pending")).toBe("pending");
    expect(mapPreapprovalStatus("paused")).toBe("cancelled");
    expect(mapPreapprovalStatus("cancelled")).toBe("cancelled");
    expect(mapPreapprovalStatus("outro")).toBeNull();
    expect(mapPreapprovalStatus(undefined)).toBeNull();
  });
  it("pagamento", () => {
    expect(mapPaymentStatus("approved")).toBe("approved");
    expect(mapPaymentStatus("rejected")).toBe("rejected");
    expect(mapPaymentStatus("cancelled")).toBe("cancelled");
    expect(mapPaymentStatus("refunded")).toBe("refunded");
    expect(mapPaymentStatus("charged_back")).toBe("refunded");
    expect(mapPaymentStatus("in_process")).toBe("pending");
    expect(mapPaymentStatus(undefined)).toBe("pending");
  });
  it("fatura: vale o pagamento dentro dela; sem ele, o status da fatura", () => {
    expect(
      mapInvoiceStatus({
        invoiceStatus: "recycling",
        paymentStatus: "approved",
      }),
    ).toBe("approved");
    expect(
      mapInvoiceStatus({
        invoiceStatus: "processed",
        paymentStatus: undefined,
      }),
    ).toBe("approved");
    expect(
      mapInvoiceStatus({
        invoiceStatus: "recycling",
        paymentStatus: undefined,
      }),
    ).toBe("rejected");
    expect(
      mapInvoiceStatus({
        invoiceStatus: "waiting for gateway",
        paymentStatus: undefined,
      }),
    ).toBe("pending");
    expect(
      mapInvoiceStatus({
        invoiceStatus: "cancelled",
        paymentStatus: undefined,
      }),
    ).toBe("cancelled");
  });
});

describe("subscriptionAfterCharge", () => {
  const paidAt = d("2026-11-11T12:00:00Z");
  it("aprovada: ativa até a próxima cobrança do Mercado Pago", () => {
    const next = d("2026-12-11T12:05:00Z");
    expect(
      subscriptionAfterCharge({
        status: "authorized",
        charge: "approved",
        paidAt,
        nextPaymentDate: next,
      }),
    ).toEqual({ status: "active", periodEnd: next });
  });
  it("aprovada sem próxima data (ou data velha): um mês depois do pagamento", () => {
    const expected = { status: "active", periodEnd: addOneMonth(paidAt) };
    expect(
      subscriptionAfterCharge({
        status: "past_due",
        charge: "approved",
        paidAt,
        nextPaymentDate: null,
      }),
    ).toEqual(expected);
    expect(
      subscriptionAfterCharge({
        status: "active",
        charge: "approved",
        paidAt,
        nextPaymentDate: d("2026-11-01T00:00:00Z"),
      }),
    ).toEqual(expected);
  });
  it("recusada ou estornada: em atraso", () => {
    for (const charge of ["rejected", "refunded"] as const)
      expect(
        subscriptionAfterCharge({
          status: "active",
          charge,
          paidAt,
          nextPaymentDate: null,
        }),
      ).toEqual({ status: "past_due" });
  });
  it("pendente/cancelada: não muda", () => {
    for (const charge of ["pending", "cancelled"] as const)
      expect(
        subscriptionAfterCharge({
          status: "active",
          charge,
          paidAt,
          nextPaymentDate: null,
        }),
      ).toBeNull();
  });
  it("assinatura cancelada: aprovação atrasada só estende o mês pago", () => {
    expect(
      subscriptionAfterCharge({
        status: "cancelled",
        charge: "approved",
        paidAt,
        nextPaymentDate: null,
      }),
    ).toEqual({ status: "cancelled", periodEnd: addOneMonth(paidAt) });
    expect(
      subscriptionAfterCharge({
        status: "cancelled",
        charge: "rejected",
        paidAt,
        nextPaymentDate: null,
      }),
    ).toBeNull();
  });
});

describe("subscriptionView / hasActiveSubscription", () => {
  const end = d("2026-12-11T12:00:00Z");
  const now = d("2026-11-20T00:00:00Z");
  it("situação para as telas", () => {
    expect(subscriptionView(null)).toBe("none");
    expect(
      subscriptionView({ status: "authorized", currentPeriodEnd: null }),
    ).toBe("processing");
    expect(
      subscriptionView({ status: "pending", currentPeriodEnd: null }),
    ).toBe("processing");
    expect(subscriptionView({ status: "active", currentPeriodEnd: end })).toBe(
      "active",
    );
    expect(
      subscriptionView({ status: "past_due", currentPeriodEnd: end }),
    ).toBe("past_due");
    expect(
      subscriptionView({ status: "cancelled", currentPeriodEnd: end }),
    ).toBe("cancelled");
  });
  it("em dia: ativa ou cancelada dentro do mês pago", () => {
    expect(
      hasActiveSubscription({ status: "active", currentPeriodEnd: end }, now),
    ).toBe(true);
    expect(
      hasActiveSubscription(
        { status: "cancelled", currentPeriodEnd: end },
        now,
      ),
    ).toBe(true);
    expect(
      hasActiveSubscription(
        { status: "cancelled", currentPeriodEnd: end },
        d("2026-12-12T00:00:00Z"),
      ),
    ).toBe(false);
    expect(
      hasActiveSubscription({ status: "past_due", currentPeriodEnd: end }, now),
    ).toBe(false);
    expect(
      hasActiveSubscription(
        { status: "authorized", currentPeriodEnd: null },
        now,
      ),
    ).toBe(false);
    expect(hasActiveSubscription(null, now)).toBe(false);
  });
  it("viva = não cancelada", () => {
    expect(isLiveSubscription("past_due")).toBe(true);
    expect(isLiveSubscription("cancelled")).toBe(false);
  });
});
