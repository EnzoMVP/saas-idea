"use server";
import { searchStoreDesigns } from "@/lib/storefront/catalog";
import { resolveStore } from "@/lib/storefront/store";
import type { DesignCardView } from "@/lib/storefront/types";

/** Próxima página dos modelos encontrados na busca da loja inteira. */
export async function loadMoreStoreSearch(
  slug: string,
  query: string,
  offset: number,
): Promise<{ cards: DesignCardView[]; nextOffset: number | null }> {
  const r = await resolveStore(slug);
  if (r.kind !== "active") return { cards: [], nextOffset: null };
  return searchStoreDesigns(r.store.id, r.store.slug, query, offset);
}
