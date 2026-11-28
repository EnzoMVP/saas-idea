import { describe, expect, it } from "vitest";
import {
  churnRate,
  isLowUsageAlert,
  planUsage,
  recurringRevenue,
  USAGE_GRACE_DAYS,
} from "./business-metrics";

const DAY = 24 * 60 * 60 * 1000;

describe("planUsage", () => {
  it("classifica pelo quanto do plano foi usado na janela", () => {
    expect(planUsage(64, 80)).toEqual({ ratio: 0.8, level: "high" });
    expect(planUsage(100, 80).level).toBe("high");
    expect(planUsage(63, 80).level).toBe("normal");
    expect(planUsage(17, 80).level).toBe("normal");
    expect(planUsage(16, 80)).toEqual({ ratio: 0.2, level: "low" });
    expect(planUsage(0, 30)).toEqual({ ratio: 0, level: "low" });
  });

  it("plano sem créditos ou consumo negativo não quebra", () => {
    expect(planUsage(5, 0)).toEqual({ ratio: 0, level: "low" });
    expect(planUsage(-3, 30).ratio).toBe(0);
  });
});

describe("isLowUsageAlert", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  const low = planUsage(1, 80);

  it("só alerta depois das primeiras semanas", () => {
    const recent = new Date(now.getTime() - (USAGE_GRACE_DAYS - 1) * DAY);
    const old = new Date(now.getTime() - USAGE_GRACE_DAYS * DAY);
    expect(isLowUsageAlert(low, recent, now)).toBe(false);
    expect(isLowUsageAlert(low, old, now)).toBe(true);
  });

  it("uso normal/alto ou sem data não é alerta", () => {
    const old = new Date(now.getTime() - 60 * DAY);
    expect(isLowUsageAlert(planUsage(40, 80), old, now)).toBe(false);
    expect(isLowUsageAlert(low, null, now)).toBe(false);
  });
});

describe("recurringRevenue", () => {
  it("soma em dia e em risco separados; ignora pendentes e canceladas", () => {
    expect(
      recurringRevenue([
        { status: "active", priceCents: 8990 },
        { status: "active", priceCents: 15990 },
        { status: "past_due", priceCents: 59900 },
        { status: "pending", priceCents: 8990 },
        { status: "authorized", priceCents: 8990 },
        { status: "cancelled", priceCents: 15990 },
      ]),
    ).toEqual({
      mrrCents: 24980,
      atRiskCents: 59900,
      payingCount: 2,
      pastDueCount: 1,
    });
  });
});

describe("churnRate", () => {
  it("canceladas no mês ÷ pagantes no início", () => {
    expect(churnRate(20, 1)).toBe(0.05);
    expect(churnRate(10, 0)).toBe(0);
  });
  it("sem base no início: null", () => {
    expect(churnRate(0, 2)).toBeNull();
  });
});
