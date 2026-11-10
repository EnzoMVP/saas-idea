import { describe, expect, it } from "vitest";
import {
  canCreateStore,
  purchaseUnlocksStore,
  storeCreationGate,
  type UnclaimedPurchase,
} from "./store-purchase";

const at = (minute: number) => new Date(Date.UTC(2026, 10, 7, 12, minute));
const p = (
  status: UnclaimedPurchase["status"],
  credits: number,
  minute: number,
): UnclaimedPurchase => ({ status, credits, createdAt: at(minute) });

describe("storeCreationGate", () => {
  it("sem compra nenhuma: escolher pacote", () => {
    expect(storeCreationGate([])).toEqual({ state: "none" });
    expect(canCreateStore([])).toBe(false);
  });

  it("pagamento aguardando: aguardando pagamento", () => {
    expect(storeCreationGate([p("pending", 80, 0)])).toEqual({
      state: "pending",
    });
  });

  it("recusado ou cancelado: tentar de novo", () => {
    expect(storeCreationGate([p("rejected", 80, 0)])).toEqual({
      state: "failed",
    });
    expect(storeCreationGate([p("cancelled", 30, 0)])).toEqual({
      state: "failed",
    });
  });

  it("estornado não libera a loja e volta a pedir o pacote", () => {
    expect(storeCreationGate([p("refunded", 80, 0)])).toEqual({
      state: "none",
    });
    expect(canCreateStore([p("refunded", 80, 0)])).toBe(false);
  });

  it("recusado e depois outro pendente: continua aguardando", () => {
    expect(
      storeCreationGate([p("rejected", 80, 0), p("pending", 80, 5)]).state,
    ).toBe("pending");
  });

  it("aprovado libera a loja, com a soma de todos os aprovados", () => {
    expect(storeCreationGate([p("approved", 80, 0)])).toEqual({
      state: "ready",
      credits: 80,
      bonusCredits: 0,
      pendingCount: 0,
    });
    expect(
      storeCreationGate([
        p("approved", 30, 0),
        p("rejected", 80, 1),
        p("approved", 400, 2),
        p("pending", 80, 3),
      ]),
    ).toEqual({
      state: "ready",
      credits: 430,
      bonusCredits: 0,
      pendingCount: 1,
    });
  });

  it("aprovado antigo vale mesmo com recusa mais recente", () => {
    expect(canCreateStore([p("approved", 30, 0), p("rejected", 80, 10)])).toBe(
      true,
    );
  });

  it("só pagamento aprovado libera", () => {
    expect(purchaseUnlocksStore("approved")).toBe(true);
    for (const s of ["pending", "rejected", "cancelled", "refunded"] as const)
      expect(purchaseUnlocksStore(s)).toBe(false);
  });
});

describe("bônus do cupom na criação da loja", () => {
  const at = (d: string) => new Date(`2026-11-0${d}T12:00:00Z`);
  it("soma o bônus do cupom aos créditos que entram", () => {
    expect(
      storeCreationGate([
        {
          status: "approved",
          credits: 30,
          couponBonusCredits: 10,
          createdAt: at("1"),
        },
      ]),
    ).toEqual({
      state: "ready",
      credits: 40,
      bonusCredits: 10,
      pendingCount: 0,
    });
  });

  it("só um bônus por pessoa, mesmo com duas compras com cupom", () => {
    const gate = storeCreationGate([
      {
        status: "approved",
        credits: 30,
        couponBonusCredits: 10,
        createdAt: at("1"),
      },
      {
        status: "approved",
        credits: 80,
        couponBonusCredits: 10,
        createdAt: at("2"),
      },
    ]);
    expect(gate).toMatchObject({ credits: 120, bonusCredits: 10 });
  });

  it("cupom em pagamento recusado não dá bônus", () => {
    const gate = storeCreationGate([
      {
        status: "rejected",
        credits: 30,
        couponBonusCredits: 10,
        createdAt: at("1"),
      },
      { status: "approved", credits: 30, createdAt: at("2") },
    ]);
    expect(gate).toMatchObject({ credits: 30, bonusCredits: 0 });
  });
});
