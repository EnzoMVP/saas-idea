"use server";
import { headers } from "next/headers";
import type { FontOption } from "@/components/editor/contract";
import { listFontsForStore } from "@/lib/fonts/server";
import type {
  CartItem,
  SubmitOrderInput,
  SubmitOrderResult,
} from "@/lib/orders/contract";
import { MAX_CART_ENTRIES } from "@/lib/storefront/cart";
import { refreshCartDisplays } from "@/lib/storefront/cart-server";
import { isDemoStoreSlug } from "@/lib/storefront/demo";
import { submitOrder } from "@/lib/storefront/orders-api";
import { resolveStore } from "@/lib/storefront/store";
import type { CartEntryDisplay } from "@/lib/storefront/types";

async function clientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("cf-connecting-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    h.get("x-real-ip") ??
    "0.0.0.0"
  );
}

/** Envia o pedido (o módulo de pedidos revalida tudo: preços, opções, Turnstile e limites). */
export async function submitOrderAction(
  input: SubmitOrderInput,
): Promise<SubmitOrderResult> {
  if (
    !input ||
    !Array.isArray(input.items) ||
    input.items.length === 0 ||
    input.items.length > MAX_CART_ENTRIES
  )
    return { ok: false, error: "invalid_input", message: "Carrinho inválido." };
  // Loja de demonstração (§4.8): nada é gravado, nenhum crédito sai. A tela nem oferece o envio.
  if (isDemoStoreSlug(String(input.storeSlug ?? "")))
    return {
      ok: false,
      error: "store_unavailable",
      message: "Esta é uma loja de demonstração: pedidos não são enviados.",
    };
  try {
    return await submitOrder(input, { ip: await clientIp() });
  } catch (e) {
    console.error("submitOrder falhou", e);
    return {
      ok: false,
      error: "store_unavailable",
      message: "Erro inesperado ao enviar o pedido.",
    };
  }
}

/** Preços, nomes, disponibilidade e URLs de imagem atuais dos itens do carrinho + fontes da loja. */
export async function refreshCartAction(
  slug: string,
  items: CartItem[],
): Promise<{
  displays: (CartEntryDisplay | null)[];
  fonts: FontOption[];
} | null> {
  const r = await resolveStore(slug);
  if (r.kind !== "active" || !Array.isArray(items)) return null;
  const list = items.slice(0, MAX_CART_ENTRIES);
  const [displays, fonts] = await Promise.all([
    refreshCartDisplays(r.store.id, list),
    listFontsForStore(r.store.id),
  ]);
  return { displays, fonts };
}
