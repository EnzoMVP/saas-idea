import { describe, expect, it } from "vitest";
import {
  CREATOR_COUPON_BONUS_CREDITS,
  checkCreatorCoupon,
  isValidCouponCode,
  normalizeCouponCode,
} from "./coupons";
import { ledgerDelta } from "./credits";

const MARI = {
  code: "MARI10",
  active: true,
  bonusCredits: CREATOR_COUPON_BONUS_CREDITS,
};

describe("normalizeCouponCode", () => {
  it("maiúsculas, sem espaços, hífens nem acentos", () => {
    expect(normalizeCouponCode(" mari 10 ")).toBe("MARI10");
    expect(normalizeCouponCode("joão-papel")).toBe("JOAOPAPEL");
    expect(normalizeCouponCode("Ana_Clara")).toBe("ANACLARA");
  });
});

describe("isValidCouponCode", () => {
  it("letras e números, de 3 a 20", () => {
    expect(isValidCouponCode("MARI10")).toBe(true);
    expect(isValidCouponCode("AB")).toBe(false);
    expect(isValidCouponCode("A".repeat(21))).toBe(false);
    expect(isValidCouponCode("MARI!")).toBe(false);
    expect(isValidCouponCode("mari10")).toBe(false);
  });
});

describe("checkCreatorCoupon", () => {
  it("cupom ativo na primeira compra: +10 créditos", () => {
    expect(
      checkCreatorCoupon({
        raw: "mari10",
        coupon: MARI,
        hasPreviousPurchase: false,
      }),
    ).toEqual({ ok: true, code: "MARI10", bonusCredits: 10 });
  });

  it("formato errado", () => {
    expect(
      checkCreatorCoupon({
        raw: "!!",
        coupon: null,
        hasPreviousPurchase: false,
      }),
    ).toEqual({ ok: false, reason: "format" });
  });

  it("não cadastrado ou desativado", () => {
    expect(
      checkCreatorCoupon({
        raw: "NADA10",
        coupon: null,
        hasPreviousPurchase: false,
      }),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      checkCreatorCoupon({
        raw: "MARI10",
        coupon: { ...MARI, active: false },
        hasPreviousPurchase: false,
      }),
    ).toEqual({ ok: false, reason: "not_found" });
  });

  it("só na primeira compra da pessoa", () => {
    expect(
      checkCreatorCoupon({
        raw: "MARI10",
        coupon: MARI,
        hasPreviousPurchase: true,
      }),
    ).toEqual({ ok: false, reason: "not_first_purchase" });
  });
});

describe("bônus no extrato", () => {
  it("soma no saldo, sem mexer no reservado", () => {
    expect(ledgerDelta("coupon_bonus", 10)).toEqual({
      balanceDelta: 10,
      reservedDelta: 0,
    });
  });
});
