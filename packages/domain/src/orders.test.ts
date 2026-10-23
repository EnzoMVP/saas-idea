import { describe, expect, it } from "vitest";
import {
  addDays,
  applyCreditDelta,
  availableCredits,
  CREDIT_PACKS,
  canTransition,
  creditsForOrder,
  customerCanCancel,
  customerStatusMessage,
  decideSubmission,
  estimateSavings,
  formatAge,
  formatBrl,
  formatWhatsapp,
  isExpired,
  isExpiringSoon,
  isPendingStatus,
  isTerminalStatus,
  ledgerDelta,
  nextStatuses,
  normalizeWhatsapp,
  ORDER_STATUSES,
  ORDER_TABS,
  orderTabFor,
  orderTotalCents,
  pendingExpiresAt,
  pickHeldOrdersToPromote,
  sellerOrderMessage,
  shouldNotifyLowBalance,
  whatsappLink,
} from "./index";

describe("máquina de estados do pedido", () => {
  it("segue o diagrama da §5.2", () => {
    expect(
      canTransition("awaiting_credits", "awaiting_approval", "system"),
    ).toBe(true);
    expect(canTransition("awaiting_approval", "approved", "seller")).toBe(true);
    expect(canTransition("approved", "in_production", "seller")).toBe(true);
    expect(canTransition("in_production", "delivered", "seller")).toBe(true);
    expect(canTransition("approved", "delivered", "seller")).toBe(true);
  });

  it("só a vendedora aprova e recusa; só o sistema expira e promove", () => {
    expect(canTransition("awaiting_approval", "approved", "customer")).toBe(
      false,
    );
    expect(canTransition("awaiting_approval", "approved", "system")).toBe(
      false,
    );
    expect(canTransition("awaiting_approval", "rejected", "customer")).toBe(
      false,
    );
    expect(canTransition("awaiting_approval", "expired", "seller")).toBe(false);
    expect(
      canTransition("awaiting_credits", "awaiting_approval", "seller"),
    ).toBe(false);
  });

  it("pedido em espera não pode ser aprovado direto (precisa de crédito)", () => {
    expect(canTransition("awaiting_credits", "approved")).toBe(false);
  });

  it("a cliente cancela só enquanto pendente (§4.7)", () => {
    for (const s of ORDER_STATUSES) {
      expect(customerCanCancel(s)).toBe(isPendingStatus(s));
    }
  });

  it("estados finais não saem do lugar", () => {
    for (const from of ORDER_STATUSES.filter(isTerminalStatus)) {
      for (const to of ORDER_STATUSES)
        expect(canTransition(from, to)).toBe(false);
    }
  });

  it("não volta para trás", () => {
    expect(canTransition("approved", "awaiting_approval")).toBe(false);
    expect(canTransition("in_production", "approved")).toBe(false);
    expect(canTransition("delivered", "in_production")).toBe(false);
  });

  it("lista os próximos estados por ator", () => {
    expect(nextStatuses("approved", "seller").sort()).toEqual([
      "delivered",
      "in_production",
    ]);
    expect(nextStatuses("awaiting_approval", "customer")).toEqual([
      "cancelled",
    ]);
  });

  it("toda situação tem exatamente uma aba", () => {
    for (const s of ORDER_STATUSES) {
      const tabs = ORDER_TABS.filter((t) =>
        (t.statuses as readonly string[]).includes(s),
      );
      expect(tabs).toHaveLength(1);
      expect(orderTabFor(s)).toBe(tabs[0]?.key);
    }
  });
});

describe("créditos", () => {
  it("1 crédito por item, independente da quantidade (§5.1)", () => {
    expect(creditsForOrder([{ quantity: 30 }])).toBe(1);
    expect(creditsForOrder([{ quantity: 1 }, { quantity: 1 }])).toBe(2);
    expect(creditsForOrder([])).toBe(0);
  });

  it("disponível = saldo − reservado", () => {
    expect(availableCredits({ balance: 10, reserved: 3 })).toBe(7);
  });

  it("lançamentos do extrato movem saldo e reservado corretamente", () => {
    let s = { balance: 0, reserved: 0 };
    s = applyCreditDelta(s, ledgerDelta("purchase", 10));
    expect(s).toEqual({ balance: 10, reserved: 0 });
    s = applyCreditDelta(s, ledgerDelta("reserve", 3));
    expect(s).toEqual({ balance: 10, reserved: 3 });
    s = applyCreditDelta(s, ledgerDelta("consume", 2));
    expect(s).toEqual({ balance: 8, reserved: 1 });
    s = applyCreditDelta(s, ledgerDelta("release", 1));
    expect(s).toEqual({ balance: 8, reserved: 0 });
  });

  it("recusa movimentações que violam as invariantes", () => {
    expect(() =>
      applyCreditDelta({ balance: 2, reserved: 0 }, ledgerDelta("reserve", 3)),
    ).toThrow();
    expect(() =>
      applyCreditDelta({ balance: 2, reserved: 0 }, ledgerDelta("release", 1)),
    ).toThrow();
    expect(() =>
      applyCreditDelta({ balance: 2, reserved: 1 }, ledgerDelta("consume", 2)),
    ).toThrow();
  });

  it("decide reserva, espera ou recusa no envio (§5.2)", () => {
    expect(decideSubmission({ available: 3, needed: 3, heldItems: 0 })).toBe(
      "reserve",
    );
    expect(decideSubmission({ available: 2, needed: 3, heldItems: 0 })).toBe(
      "hold",
    );
    expect(decideSubmission({ available: 0, needed: 3, heldItems: 7 })).toBe(
      "hold",
    );
    expect(decideSubmission({ available: 0, needed: 3, heldItems: 8 })).toBe(
      "reject",
    );
    expect(decideSubmission({ available: 0, needed: 11, heldItems: 0 })).toBe(
      "reject",
    );
  });

  it("promove pedidos em espera por ordem de chegada", () => {
    const held = [
      { id: "a", creditsRequired: 2 },
      { id: "b", creditsRequired: 5 },
      { id: "c", creditsRequired: 1 },
      { id: "d", creditsRequired: 1 },
    ];
    expect(pickHeldOrdersToPromote(3, held).map((o) => o.id)).toEqual([
      "a",
      "c",
    ]);
    expect(pickHeldOrdersToPromote(9, held).map((o) => o.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(pickHeldOrdersToPromote(0, held)).toEqual([]);
  });

  it("avisa saldo baixo no máximo uma vez por dia", () => {
    const now = new Date("2026-10-23T12:00:00Z");
    expect(shouldNotifyLowBalance(5, null, now)).toBe(true);
    expect(shouldNotifyLowBalance(6, null, now)).toBe(false);
    expect(
      shouldNotifyLowBalance(0, new Date("2026-10-23T01:00:00Z"), now),
    ).toBe(false);
    expect(
      shouldNotifyLowBalance(0, new Date("2026-10-22T12:00:00Z"), now),
    ).toBe(true);
  });

  it("pacotes da §5.4 com o de 100 em destaque", () => {
    expect(CREDIT_PACKS.map((p) => [p.credits, p.priceCents])).toEqual([
      [30, 6000],
      [60, 9000],
      [100, 9900],
      [300, 24900],
      [1000, 69000],
    ]);
    expect(
      CREDIT_PACKS.filter((p) => p.highlighted).map((p) => p.credits),
    ).toEqual([100]);
  });
});

describe("preço", () => {
  it("total = Σ preço × quantidade", () => {
    expect(
      orderTotalCents([
        { unitPriceCents: 6000, quantity: 2 },
        { unitPriceCents: 6000, quantity: 1 },
      ]),
    ).toBe(18000);
  });

  it("formata em reais", () => {
    expect(formatBrl(18000)).toBe("R$ 180,00");
    expect(formatBrl(123456)).toBe("R$ 1.234,56");
    expect(formatBrl(99)).toBe("R$ 0,99");
    expect(formatBrl(100000000)).toBe("R$ 1.000.000,00");
    expect(formatBrl(-500)).toBe("-R$ 5,00");
  });
});

describe("calculadora de economia (§8)", () => {
  it("calcula horas, pacote e custo", () => {
    const e = estimateSavings({ productsPerMonth: 80, minutesPerProduct: 20 });
    expect(e.hoursSaved).toBeCloseTo(26.667, 2);
    expect(e.recommendedPack.credits).toBe(100);
    expect(e.monthlyCostCents).toBe(7920);
    expect(e.costPerHourCents).toBe(297);
    expect(e.packMonths).toBeCloseTo(1.25);
  });

  it("escolhe o menor pacote que cobre o mês", () => {
    expect(
      estimateSavings({ productsPerMonth: 10, minutesPerProduct: 20 })
        .recommendedPack.credits,
    ).toBe(30);
    expect(
      estimateSavings({ productsPerMonth: 30, minutesPerProduct: 20 })
        .recommendedPack.credits,
    ).toBe(30);
    expect(
      estimateSavings({ productsPerMonth: 31, minutesPerProduct: 20 })
        .recommendedPack.credits,
    ).toBe(60);
    expect(
      estimateSavings({ productsPerMonth: 500, minutesPerProduct: 20 })
        .recommendedPack.credits,
    ).toBe(1000);
  });

  it("limita a faixa 10–500 e trata zero minutos", () => {
    expect(
      estimateSavings({ productsPerMonth: 2, minutesPerProduct: 60 })
        .hoursSaved,
    ).toBe(10);
    expect(
      estimateSavings({ productsPerMonth: 9999, minutesPerProduct: 6 })
        .hoursSaved,
    ).toBe(50);
    expect(
      estimateSavings({ productsPerMonth: 50, minutesPerProduct: 0 })
        .costPerHourCents,
    ).toBe(0);
  });
});

describe("WhatsApp", () => {
  it.each([
    ["(11) 99999-8888", "5511999998888"],
    ["11999998888", "5511999998888"],
    ["+55 11 99999-8888", "5511999998888"],
    ["011 99999 8888", "5511999998888"],
    ["5511999998888", "5511999998888"],
    ["(21) 3333-4444", "552133334444"],
  ])("normaliza %s", (input, expected) => {
    expect(normalizeWhatsapp(input)).toBe(expected);
  });

  it.each([
    "",
    "abc",
    "12345",
    "(00) 99999-8888",
    "(11) 89999-8888",
    "1199999888877",
  ])("recusa %s", (input) => {
    expect(normalizeWhatsapp(input)).toBeNull();
  });

  it("formata e monta link wa.me", () => {
    expect(formatWhatsapp("5511999998888")).toBe("(11) 99999-8888");
    expect(whatsappLink("5511999998888", "Oi! #1")).toBe(
      "https://wa.me/5511999998888?text=Oi!%20%231",
    );
  });

  it("mensagem da cliente para a vendedora", () => {
    expect(
      sellerOrderMessage({
        orderNumber: 1234,
        items: [
          { quantity: 2, productName: "Agenda 2027", sizeLabel: "A5" },
          { quantity: 1, productName: "Caderno", sizeLabel: "Universitário" },
        ],
        totalCents: 18000,
        trackingUrl: "https://x/pedido/abc",
      }),
    ).toBe(
      "Oi! Fiz o pedido #1234 na sua loja: 2× Agenda 2027 A5, 1× Caderno Universitário. Total R$ 180,00. Acompanhar: https://x/pedido/abc",
    );
  });

  it("mensagem da vendedora para cada status", () => {
    for (const s of ORDER_STATUSES) {
      const m = customerStatusMessage(s, {
        customerName: "Ana Clara",
        orderNumber: 7,
        storeName: "Ana Papelaria",
        trackingUrl: "https://x/pedido/t",
      });
      expect(m).toContain("#7");
      expect(m).toContain("Oi Ana!");
      expect(m).toContain("https://x/pedido/t");
    }
  });
});

describe("prazos", () => {
  const now = new Date("2026-10-23T12:00:00Z");
  it("pendente expira em 7 dias", () => {
    expect(pendingExpiresAt(now).toISOString()).toBe(
      "2026-10-30T12:00:00.000Z",
    );
    expect(isExpired(addDays(now, -0.001), now)).toBe(true);
    expect(isExpired(null, now)).toBe(false);
  });
  it("avisa nas últimas 24 h", () => {
    expect(isExpiringSoon(addDays(now, 0.5), now)).toBe(true);
    expect(isExpiringSoon(addDays(now, 2), now)).toBe(false);
    expect(isExpiringSoon(addDays(now, -1), now)).toBe(false);
  });
  it("idade legível", () => {
    expect(formatAge(now, now)).toBe("agora");
    expect(formatAge(new Date(now.getTime() - 5 * 60000), now)).toBe(
      "há 5 min",
    );
    expect(formatAge(addDays(now, -1), now)).toBe("há 1 dia");
    expect(formatAge(addDays(now, -3), now)).toBe("há 3 dias");
  });
});
