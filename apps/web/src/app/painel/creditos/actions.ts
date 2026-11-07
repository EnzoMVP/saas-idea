"use server";

import { findCreditPack, showAutoRenewOptInAtCheckout } from "@capaki/domain";
import { getAutoRenewStatus, isOrdersError } from "@capaki/orders";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { CHOSEN_PACK_COOKIE } from "@/lib/credits/chosen-pack";
import { simulateApprovedPayment, startPurchase } from "@/lib/payments";

/** Botão "Comprar" de um pacote: cria o pagamento e leva ao checkout do Mercado Pago. */
export async function purchaseAction(formData: FormData): Promise<void> {
  const { store } = await requireSeller();
  const packKey = String(formData.get("packKey") ?? "");
  if (!findCreditPack(packKey)) redirect("/painel/creditos?pagamento=falha");
  let url: string;
  try {
    // A opção só existe na primeira compra (§5.5); depois, a renovação se configura no painel.
    const optIn =
      formData.get("autoRenew") === "on" &&
      showAutoRenewOptInAtCheckout(
        (await getAutoRenewStatus(store.id)).approvedPurchases,
      );
    url = (await startPurchase(store.id, packKey, optIn)).redirectUrl;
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
