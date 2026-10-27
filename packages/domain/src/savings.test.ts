import { describe, expect, it } from "vitest";
import type { CreditPack } from "./index";
import { estimateSavings, packUnitPriceCents, recommendPack } from "./savings";

describe("packUnitPriceCents", () => {
  it("divide o preço pelos créditos", () => {
    expect(
      packUnitPriceCents({ key: "p100", credits: 100, priceCents: 9900 }),
    ).toBe(99);
    expect(
      packUnitPriceCents({ key: "p300", credits: 300, priceCents: 24900 }),
    ).toBe(83);
  });
});

describe("recommendPack", () => {
  it.each([
    [1, "p30"],
    [10, "p30"],
    [30, "p30"],
    [31, "p60"],
    [60, "p60"],
    [61, "p100"],
    [100, "p100"],
    [101, "p300"],
    [300, "p300"],
    [301, "p1000"],
    [500, "p1000"],
    [1000, "p1000"],
  ])("%i produtos/mês → %s", (products, key) => {
    expect(recommendPack(products).key).toBe(key);
  });

  it("usa o maior pacote quando nenhum cobre o mês", () => {
    expect(recommendPack(5000).key).toBe("p1000");
  });

  it("arredonda produtos fracionados para cima (um produto a mais precisa de crédito)", () => {
    expect(recommendPack(30.2).key).toBe("p60");
  });

  it("trata zero/negativo/NaN como zero (menor pacote)", () => {
    expect(recommendPack(0).key).toBe("p30");
    expect(recommendPack(-5).key).toBe("p30");
    expect(recommendPack(Number.NaN).key).toBe("p30");
  });

  it("escolhe o mais barato entre os que cobrem, independente da ordem da lista", () => {
    const packs: CreditPack[] = [
      { key: "big", credits: 500, priceCents: 40000 },
      { key: "small", credits: 50, priceCents: 9000 },
      { key: "mid", credits: 120, priceCents: 15000 },
    ];
    expect(recommendPack(40, packs).key).toBe("small");
    expect(recommendPack(100, packs).key).toBe("mid");
    expect(recommendPack(900, packs).key).toBe("big");
  });

  it("falha com lista vazia", () => {
    expect(() => recommendPack(10, [])).toThrow();
  });
});

describe("estimateSavings", () => {
  it("caso padrão da landing: 100 produtos × 20 min", () => {
    const r = estimateSavings({ productsPerMonth: 100, minutesPerProduct: 20 });
    expect(r.hoursSaved).toBeCloseTo(33.3, 5);
    expect(r.recommendedPack.key).toBe("p100");
    expect(r.monthlyCostCents).toBe(9900);
    expect(r.costPerHourCents).toBe(Math.round(9900 / 33.3));
  });

  it("10 produtos × 20 min: pacote de 30, custo pelo preço unitário", () => {
    const r = estimateSavings({ productsPerMonth: 10, minutesPerProduct: 20 });
    expect(r.hoursSaved).toBeCloseTo(3.3, 5);
    expect(r.recommendedPack.key).toBe("p30");
    expect(r.monthlyCostCents).toBe(2000);
    expect(r.costPerHourCents).toBe(606);
  });

  it("500 produtos × 15 min: pacote de 1.000", () => {
    const r = estimateSavings({ productsPerMonth: 500, minutesPerProduct: 15 });
    expect(r.hoursSaved).toBe(125);
    expect(r.recommendedPack.key).toBe("p1000");
    expect(r.monthlyCostCents).toBe(34500);
    expect(r.costPerHourCents).toBe(276);
  });

  it("300 produtos: pacote de 300 a R$ 0,83", () => {
    const r = estimateSavings({ productsPerMonth: 300, minutesPerProduct: 30 });
    expect(r.hoursSaved).toBe(150);
    expect(r.monthlyCostCents).toBe(24900);
    expect(r.costPerHourCents).toBe(166);
  });

  it("sem minutos não há hora economizada nem custo por hora", () => {
    const r = estimateSavings({ productsPerMonth: 50, minutesPerProduct: 0 });
    expect(r.hoursSaved).toBe(0);
    expect(r.costPerHourCents).toBe(0);
    expect(r.recommendedPack.key).toBe("p60");
    expect(r.monthlyCostCents).toBe(7500);
  });

  it("sem produtos o custo é zero", () => {
    const r = estimateSavings({ productsPerMonth: 0, minutesPerProduct: 20 });
    expect(r).toMatchObject({
      hoursSaved: 0,
      monthlyCostCents: 0,
      costPerHourCents: 0,
    });
  });

  it("entradas inválidas viram zero", () => {
    const r = estimateSavings({
      productsPerMonth: Number.POSITIVE_INFINITY,
      minutesPerProduct: -10,
    });
    expect(r.hoursSaved).toBe(0);
    expect(r.monthlyCostCents).toBe(0);
  });

  it("arredonda produtos fracionados", () => {
    const r = estimateSavings({ productsPerMonth: 99.6, minutesPerProduct: 6 });
    expect(r.hoursSaved).toBe(10);
    expect(r.monthlyCostCents).toBe(9900);
  });

  it("80 produtos × 20 min: pacote de 100 que dura 1,25 mês", () => {
    const r = estimateSavings({ productsPerMonth: 80, minutesPerProduct: 20 });
    expect(r.hoursSaved).toBe(26.7);
    expect(r.recommendedPack.credits).toBe(100);
    expect(r.monthlyCostCents).toBe(7920);
    expect(r.costPerHourCents).toBe(297);
    expect(r.packMonths).toBeCloseTo(1.25);
  });

  it.each([
    [10, 30],
    [30, 30],
    [31, 60],
    [500, 1000],
  ])("%i produtos/mês → pacote de %i", (products, credits) => {
    expect(
      estimateSavings({ productsPerMonth: products, minutesPerProduct: 20 })
        .recommendedPack.credits,
    ).toBe(credits);
  });

  it("sem produtos o pacote não tem duração", () => {
    expect(
      estimateSavings({ productsPerMonth: 0, minutesPerProduct: 20 })
        .packMonths,
    ).toBe(0);
  });
});
