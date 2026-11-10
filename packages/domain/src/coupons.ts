// Cupom de criadora (spec §5.4.2): código em letras maiúsculas divulgado por uma criadora de conteúdo.
// Usado na PRIMEIRA compra de uma pessoa, dá +10 créditos de bônus em qualquer pacote (o preço não muda).

/** Créditos extras do cupom, em qualquer pacote. */
export const CREATOR_COUPON_BONUS_CREDITS = 10;

/** Letras (sem acento) e números, de 3 a 20. */
export const COUPON_CODE_RE = /^[A-Z0-9]{3,20}$/;

/**
 * Como a pessoa digitou → como o cupom é guardado: maiúsculas, sem espaços, sem acentos
 * ("mari 10" → "MARI10", "joão" → "JOAO").
 */
export function normalizeCouponCode(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s_-]+/g, "")
    .toUpperCase();
}

export function isValidCouponCode(code: string): boolean {
  return COUPON_CODE_RE.test(code);
}

export type CouponCheck =
  | { ok: true; code: string; bonusCredits: number }
  | { ok: false; reason: "format" | "not_found" | "not_first_purchase" };

/**
 * O cupom vale nesta compra? Só na primeira compra da pessoa (nenhum pagamento aprovado antes) e só
 * cupom cadastrado e ativo.
 */
export function checkCreatorCoupon(input: {
  raw: string;
  coupon: { code: string; active: boolean; bonusCredits: number } | null;
  hasPreviousPurchase: boolean;
}): CouponCheck {
  const code = normalizeCouponCode(input.raw);
  if (!isValidCouponCode(code)) return { ok: false, reason: "format" };
  if (!input.coupon?.active || input.coupon.code !== code)
    return { ok: false, reason: "not_found" };
  if (input.hasPreviousPurchase)
    return { ok: false, reason: "not_first_purchase" };
  return { ok: true, code, bonusCredits: input.coupon.bonusCredits };
}

export const COUPON_ERROR_MESSAGES: Record<
  Extract<CouponCheck, { ok: false }>["reason"],
  string
> = {
  format: "Cupom inválido. Use só letras e números, como MARI10.",
  not_found: "Esse cupom não existe ou não está mais valendo.",
  not_first_purchase: "O cupom de criadora vale só na primeira compra.",
};
