"use server";
// Primeira assinatura, antes de existir a loja (spec §5.4.1): plano mensal pago no cartão.

import { findCreditPack } from "@capaki/domain";
import {
  checkCouponForUser,
  isOrdersError,
  ProviderError,
  recurringProviderEnabled,
  recurringSimulationEnabled,
  startFirstSubscription,
  type UserCouponCheck,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { getSellerSession } from "@/lib/auth/session";
import { BRAND_NAME } from "@/lib/brand";
import { CHOSEN_PACK_COOKIE } from "@/lib/credits/chosen-pack";
import { simulateApprovedFirstPurchase } from "@/lib/payments";

export interface SubscribeResult {
  ok: boolean;
  message: string;
  /** Cupom recusado ao pagar (nada foi cobrado): a tela mostra o motivo no campo do cupom. */
  couponError?: string;
}

const subscribeSchema = z.object({
  packKey: z.string(),
  coupon: z.string().max(40).optional(),
  card: z.object({
    token: z.string().min(8).max(200),
    paymentMethodId: z.string().regex(/^[a-z0-9_]{2,30}$/),
    paymentTypeId: z.enum(["credit_card", "debit_card", "prepaid_card"]),
    last4: z.string().regex(/^\d{4}$/),
  }),
});

/** "Assinar" na primeira compra: cadastra o cartão e cobra o plano na hora (com o cupom, se houver). */
export async function subscribeAction(
  input: z.input<typeof subscribeSchema>,
): Promise<SubscribeResult> {
  const session = await getSellerSession();
  if (!session) return { ok: false, message: "Entre de novo." };
  if (session.store)
    return {
      ok: false,
      message: "Você já tem loja: troque de plano em Créditos.",
    };
  const parsed = subscribeSchema.safeParse(input);
  if (!parsed.success || !findCreditPack(parsed.data.packKey))
    return { ok: false, message: "Dados do cartão incompletos." };
  if (!recurringProviderEnabled() && !recurringSimulationEnabled())
    return {
      ok: false,
      message: "Pagamentos indisponíveis no momento. Tente mais tarde.",
    };
  const coupon = parsed.data.coupon?.trim() || null;
  try {
    const res = await startFirstSubscription({
      userId: session.userId,
      email: session.email,
      packKey: parsed.data.packKey,
      card: parsed.data.card,
      coupon,
      statementDescriptor: BRAND_NAME.toUpperCase(),
    });
    (await cookies()).delete(CHOSEN_PACK_COOKIE);
    refresh();
    if (res.status === "approved")
      return { ok: true, message: "Pagamento aprovado! Agora é a sua loja." };
    if (res.status === "pending")
      return {
        ok: true,
        message:
          "Pagamento enviado. Assim que o Mercado Pago confirmar, você cria a loja.",
      };
    return {
      ok: false,
      message:
        "O cartão foi recusado e nada foi cobrado. Confira os dados ou tente outro cartão.",
    };
  } catch (err) {
    if (isOrdersError(err))
      return err.code === "invalid_coupon"
        ? { ok: false, message: err.message, couponError: err.message }
        : { ok: false, message: err.message };
    if (err instanceof ProviderError) {
      console.error("[assinatura] Mercado Pago recusou", err.status, err.body);
      refresh();
      return {
        ok: false,
        message:
          "O Mercado Pago não aceitou este cartão e nada foi cobrado. Confira os dados ou tente outro cartão.",
      };
    }
    console.error("[assinatura] falha ao assinar", err);
    return {
      ok: false,
      message: "Não deu certo agora. Tente de novo em instantes.",
    };
  }
}

/** "Aplicar" do cupom de criadora: confere antes de pagar (o servidor confere de novo ao pagar). */
export async function checkCouponAction(raw: string): Promise<UserCouponCheck> {
  const session = await getSellerSession();
  if (!session) return { ok: false, message: "Entre de novo." };
  if (session.store)
    return {
      ok: false,
      message: "O cupom de criadora vale só na primeira compra.",
    };
  return checkCouponForUser(session.userId, String(raw).slice(0, 40));
}

/** Só desenvolvimento (sem MERCADOPAGO_ACCESS_TOKEN): aprova como se o webhook tivesse chegado. */
export async function simulateFirstPurchaseAction(
  paymentId: string,
): Promise<{ ok: boolean; message: string }> {
  const session = await getSellerSession();
  if (!session) return { ok: false, message: "Entre de novo." };
  if (!z.uuid().safeParse(paymentId).success)
    return { ok: false, message: "Pagamento inválido." };
  try {
    const res = await simulateApprovedFirstPurchase(session.userId, paymentId);
    refresh();
    return {
      ok: true,
      message: `Pagamento aprovado: ${res.payment.credits} créditos esperando a sua loja.`,
    };
  } catch (err) {
    if (isOrdersError(err)) return { ok: false, message: err.message };
    throw err;
  }
}
