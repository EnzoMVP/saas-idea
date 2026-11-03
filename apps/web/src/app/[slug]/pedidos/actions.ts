"use server";
import {
  type CustomerOrderSummary,
  getCustomerOrderSummaries,
} from "@/lib/storefront/orders-api";
import { resolveStore } from "@/lib/storefront/store";

export type MyOrdersLookup =
  | { ok: true; orders: CustomerOrderSummary[] }
  | { ok: false };

/**
 * Status atual dos pedidos guardados no aparelho. Recebe os tokens secretos; só devolve os
 * pedidos desta loja que existem (o resto a tela mostra como "não encontrado").
 */
export async function lookupMyOrdersAction(
  slug: string,
  tokens: string[],
): Promise<MyOrdersLookup> {
  if (typeof slug !== "string") return { ok: false };
  const r = await resolveStore(slug);
  if (r.kind !== "active") return { ok: false };
  try {
    return {
      ok: true,
      orders: await getCustomerOrderSummaries(r.store.id, tokens),
    };
  } catch (e) {
    console.error("lookupMyOrders falhou", e);
    return { ok: false };
  }
}
