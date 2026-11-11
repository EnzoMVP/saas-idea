"use server";

import { findCreditPack } from "@capaki/domain";
import { isOrdersError } from "@capaki/orders";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { CHOSEN_PACK_COOKIE } from "@/lib/credits/chosen-pack";
import { simulateApprovedPayment, startPurchase } from "@/lib/payments";

/** Créditos avulsos (§5.4): cria o pagamento único e leva ao checkout do Mercado Pago (Pix ou cartão). */
export async function purchaseAction(formData: FormData): Promise<void> {
  const { store } = await requireSeller();
  const packKey = String(formData.get("packKey") ?? "");
  if (!findCreditPack(packKey)) redirect("/painel/creditos?pagamento=falha");
  let url: string;
  try {
    url = (await startPurchase(store.id, packKey)).redirectUrl;
    (await cookies()).delete(CHOSEN_PACK_COOKIE);
  } catch (err) {
    console.error("[créditos] falha ao iniciar compra", err);
    redirect(
      `/painel/creditos?pagamento=erro${isOrdersError(err) ? "" : "&tecnico=1"}`,
    );
  }
  redirect(url);
}

/** Só desenvolvimento (sem MERCADOPAGO_ACCESS_TOKEN): aprova como se o webhook tivesse chegado. */
export async function simulatePaymentAction(
  paymentId: string,
): Promise<{ ok: boolean; message: string }> {
  const { store } = await requireSeller();
  if (!z.uuid().safeParse(paymentId).success)
    return { ok: false, message: "Pagamento inválido." };
  try {
    const res = await simulateApprovedPayment(store.id, paymentId);
    refresh();
    const promoted = res.promotedOrderIds.length;
    return {
      ok: true,
      message: res.credited
        ? `${res.payment.credits} créditos adicionados${promoted ? ` · ${promoted} pedido(s) liberado(s) da espera` : ""}.`
        : "Este pagamento já tinha sido aprovado.",
    };
  } catch (err) {
    if (isOrdersError(err)) return { ok: false, message: err.message };
    throw err;
  }
}
