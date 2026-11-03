import { describe, expect, it } from "vitest";
import { CREDIT_PACKS, type CreditPack } from "./index";
import {
  estimateSavings,
  packDiscountPercent,
  packUnitPriceCents,
  packUnitPriceDisplayCents,
  recommendPack,
} from "./savings";

describe("packUnitPriceCents", () => {
  it("divide o preço pelos créditos", () => {
    expect(
      packUnitPriceCents({
        key: "p80",
        name: "Popular",
        credits: 80,
        priceCents: 15990,
      }),
    ).toBe(199.875);
    expect(
      packUnitPriceCents({
        key: "p400",
        name: "Escala",
        credits: 400,
        priceCents: 59900,
      }),
    ).toBe(149.75);
  });
});

describe("packDiscountPercent", () => {
  it.each([
    ["p30", 0],
    ["p80", 33],
    ["p400", 50],
  ])("%s → %i%% de economia por produto", (key, percent) => {
    const pack = CREDIT_PACKS.find((p) => p.key === key);
    if (!pack) throw new Error(key);
    expect(packDiscountPercent(pack)).toBe(percent);
  });

  it("compara com o menor pacote, independente da ordem da lista", () => {
    const packs: CreditPack[] = [
      { key: "big", name: "B", credits: 100, priceCents: 5000 },
      { key: "small", name: "S", credits: 10, priceCents: 1000 },
    ];
    expect(packDiscountPercent(packs[0] as CreditPack, packs)).toBe(50);
    expect(packDiscountPercent(packs[1] as CreditPack, packs)).toBe(0);
  });

  it("nunca negativo e 0 sem pacotes", () => {
    const packs: CreditPack[] = [
      { key: "a", name: "A", credits: 10, priceCents: 1000 },
      { key: "b", name: "B", credits: 20, priceCents: 3000 },
    ];
    expect(packDiscountPercent(packs[1] as CreditPack, packs)).toBe(0);
    expect(packDiscountPercent(packs[0] as CreditPack, [])).toBe(0);
  });
});

describe("recommendPack", () => {
  it.each([
    [1, "p30"],
    [10, "p30"],
    [30, "p30"],
    [31, "p80"],
    [80, "p80"],
    [81, "p400"],
    [100, "p400"],
    [400, "p400"],
    [500, "p400"],
  ])("%i produtos/mês → %s", (products, key) => {
    expect(recommendPack(products).key).toBe(key);
  });

  it("usa o maior pacote quando nenhum cobre o mês", () => {
    expect(recommendPack(5000).key).toBe("p400");
  });

  it("arredonda produtos fracionados para cima (um produto a mais precisa de crédito)", () => {
    expect(recommendPack(30.2).key).toBe("p80");
  });

  it("trata zero/negativo/NaN como zero (menor pacote)", () => {
    expect(recommendPack(0).key).toBe("p30");
    expect(recommendPack(-5).key).toBe("p30");
    expect(recommendPack(Number.NaN).key).toBe("p30");
  });

  it("escolhe o mais barato entre os que cobrem, independente da ordem da lista", () => {
    const packs: CreditPack[] = [
      { key: "big", name: "B", credits: 500, priceCents: 40000 },
      { key: "small", name: "S", credits: 50, priceCents: 9000 },
      { key: "mid", name: "M", credits: 120, priceCents: 15000 },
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
  it("100 produtos × 20 min: o Popular (80) não cobre, vai para o Escala", () => {
    const r = estimateSavings({ productsPerMonth: 100, minutesPerProduct: 20 });
    expect(r.hoursSaved).toBeCloseTo(33.3, 5);
    expect(r.recommendedPack.key).toBe("p400");
    expect(r.monthlyCostCents).toBe(14975);
    expect(r.costPerHourCents).toBe(Math.round(14975 / 33.3));
  });

  it("10 produtos × 20 min: pacote de 30, custo pelo preço unitário", () => {
    const r = estimateSavings({ productsPerMonth: 10, minutesPerProduct: 20 });
    expect(r.hoursSaved).toBeCloseTo(3.3, 5);
    expect(r.recommendedPack.key).toBe("p30");
    expect(r.monthlyCostCents).toBe(2997);
    expect(r.costPerHourCents).toBe(908);
  });

  it("500 produtos × 15 min: nenhum cobre o mês, usa o maior (400)", () => {
    const r = estimateSavings({ productsPerMonth: 500, minutesPerProduct: 15 });
    expect(r.hoursSaved).toBe(125);
    expect(r.recommendedPack.key).toBe("p400");
    expect(r.monthlyCostCents).toBe(74875);
    expect(r.costPerHourCents).toBe(599);
  });

  it("300 produtos: pacote de 400 a R$ 1,4975 por produto", () => {
    const r = estimateSavings({ productsPerMonth: 300, minutesPerProduct: 30 });
    expect(r.hoursSaved).toBe(150);
    expect(r.recommendedPack.key).toBe("p400");
    expect(r.monthlyCostCents).toBe(44925);
    expect(r.costPerHourCents).toBe(300);
  });

  it("sem minutos não há hora economizada nem custo por hora", () => {
    const r = estimateSavings({ productsPerMonth: 50, minutesPerProduct: 0 });
    expect(r.hoursSaved).toBe(0);
    expect(r.costPerHourCents).toBe(0);
    expect(r.recommendedPack.key).toBe("p80");
    expect(r.monthlyCostCents).toBe(9994);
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
    expect(r.monthlyCostCents).toBe(14975);
  });

  it("caso padrão da landing: 80 produtos × 20 min, o Popular dura 1 mês", () => {
    const r = estimateSavings({ productsPerMonth: 80, minutesPerProduct: 20 });
    expect(r.hoursSaved).toBe(26.7);
    expect(r.recommendedPack.key).toBe("p80");
    expect(r.monthlyCostCents).toBe(15990);
    expect(r.costPerHourCents).toBe(599);
    expect(r.packMonths).toBeCloseTo(1);
  });

  it.each([
    [10, 30],
    [30, 30],
    [31, 80],
    [80, 80],
    [81, 400],
    [500, 400],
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

describe("packUnitPriceDisplayCents", () => {
  it.each([
    ["p30", 299],
    ["p80", 199],
    ["p400", 149],
  ])("%s → %i centavos (arredonda para baixo)", (key, cents) => {
    const pack = CREDIT_PACKS.find((p) => p.key === key);
    if (!pack) throw new Error(key);
    expect(packUnitPriceDisplayCents(pack)).toBe(cents);
  });
});
