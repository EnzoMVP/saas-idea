"use server";
// Primeira assinatura, antes de existir a loja (spec §5.4.1): assinatura mensal no Mercado Pago, no cartão.

import { findCreditPack } from "@capaki/domain";
import {
  checkCouponForUser,
  isOrdersError,
  isProviderAuthError,
  isProviderRefusal,
  ProviderError,
  startFirstSubscription,
  subscriptionProviderEnabled,
  subscriptionSimulationEnabled,
  type UserCouponCheck,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { getSellerSession } from "@/lib/auth/session";
import { subscriptionBackUrl } from "@/lib/billing/urls";
import { CHOSEN_PACK_COOKIE } from "@/lib/credits/chosen-pack";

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
    issuerId: z.string().max(30).nullable(),
    last4: z
      .string()
      .regex(/^\d{4}$/)
      .nullable(),
  }),
});

/** "Assinar" na primeira compra: cria a assinatura no Mercado Pago com o cartão (e o cupom, se houver). */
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
  if (!subscriptionProviderEnabled() && !subscriptionSimulationEnabled())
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
      backUrl: subscriptionBackUrl("/painel/comecar"),
    });
    (await cookies()).delete(CHOSEN_PACK_COOKIE);
    refresh();
    if (res.status === "approved")
      return { ok: true, message: "Pagamento aprovado! Agora é a sua loja." };
    if (res.status === "processing" || res.status === "scheduled")
      return {
        ok: true,
        message:
          "Assinatura feita. Assim que o Mercado Pago confirmar o pagamento, você cria a loja.",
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
      console.error("[assinatura] Mercado Pago", err.status, err.body);
      refresh();
      return {
        ok: false,
        message: isProviderAuthError(err)
          ? "Não conseguimos processar pagamentos agora e nada foi cobrado. Tente de novo mais tarde."
          : isProviderRefusal(err)
            ? "O Mercado Pago não aceitou este cartão e nada foi cobrado. Confira os dados ou tente outro cartão."
            : "O Mercado Pago não respondeu. Tente de novo em instantes.",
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
