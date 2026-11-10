"use server";
// Primeira compra, antes de existir a loja (spec §5.4.1).

import { findCreditPack } from "@capaki/domain";
import {
  checkCouponForUser,
  isOrdersError,
  type UserCouponCheck,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSellerSession } from "@/lib/auth/session";
import { CHOSEN_PACK_COOKIE } from "@/lib/credits/chosen-pack";
import {
  simulateApprovedFirstPurchase,
  startFirstPurchase,
} from "@/lib/payments";

const HERE = "/painel/comecar";

/** "Pagar" de um pacote no primeiro uso: cria o pagamento da usuária e leva ao Mercado Pago. */
export async function firstPurchaseAction(formData: FormData): Promise<void> {
  const session = await getSellerSession();
  if (!session) redirect("/entrar");
  // Já tem loja: compra normal, pelos créditos da loja.
  if (session.store) redirect("/painel/creditos");
  const packKey = String(formData.get("packKey") ?? "");
  if (!findCreditPack(packKey)) redirect(`${HERE}?pagamento=erro`);
  const coupon = String(formData.get("coupon") ?? "")
    .trim()
    .slice(0, 40);
  let url: string;
  try {
    url = (
      await startFirstPurchase(
        session.userId,
        packKey,
        formData.get("autoRenew") === "on",
        coupon || null,
      )
    ).redirectUrl;
  } catch (err) {
    // Cupom recusado: volta para os pacotes com o cupom e o motivo (nada foi cobrado).
    if (isOrdersError(err) && err.code === "invalid_coupon")
      redirect(
        `${HERE}?pacote=${packKey}&cupom=${encodeURIComponent(coupon)}&cupomErro=1`,
      );
    console.error("[primeira compra] falha ao iniciar", err);
    redirect(`${HERE}?pagamento=erro${isOrdersError(err) ? "" : "&tecnico=1"}`);
  }
  (await cookies()).delete(CHOSEN_PACK_COOKIE);
  redirect(url);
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
