"use server";
import { listDesigns } from "@/lib/storefront/catalog";
import { resolveStore } from "@/lib/storefront/store";
import type { DesignCardView } from "@/lib/storefront/types";

/** Próxima página da grade de modelos (rolagem infinita). */
export async function loadMoreDesigns(
  slug: string,
  productId: string,
  themeId: string | null,
  query: string | null,
  offset: number,
): Promise<{ cards: DesignCardView[]; nextOffset: number | null }> {
  const r = await resolveStore(slug);
  if (r.kind !== "active") return { cards: [], nextOffset: null };
  return listDesigns(r.store.id, productId, themeId, query, offset);
}
