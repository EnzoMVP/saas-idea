"use server";
import { cancelOrderByCustomer } from "@/lib/storefront/orders-api";
import { publicStoreById } from "@/lib/storefront/store";
import { fetchOrder, orderCartEntries } from "@/lib/storefront/tracking";
import type { CartEntry } from "@/lib/storefront/types";

export type CancelAndReopenResult =
  | { ok: true; storeId: string; storeSlug: string; entries: CartEntry[] }
  | { ok: false; message: string };

/** "Cancelar e corrigir": cancela o pedido pendente e devolve os itens para o carrinho da cliente. */
export async function cancelAndReopenAction(
  token: string,
): Promise<CancelAndReopenResult> {
  const order = await fetchOrder(token);
  if (!order) return { ok: false, message: "Pedido não encontrado." };
  const r = await cancelOrderByCustomer(token);
  if (!r.ok)
    return {
      ok: false,
      message:
        r.error === "not_cancellable"
          ? "Este pedido já foi aprovado pela vendedora. Para mudar algo, fale com ela pelo WhatsApp."
          : "Pedido não encontrado.",
    };
  const store = await publicStoreById(order.order.storeId);
  if (!store) return { ok: false, message: "Loja não encontrada." };
  return {
    ok: true,
    storeId: store.id,
    storeSlug: store.slug,
    entries: await orderCartEntries(order),
  };
}
