"use server";
import { listCoverChoices } from "@/lib/storefront/catalog";
import { resolveStore } from "@/lib/storefront/store";
import type { CoverChoiceView } from "@/lib/storefront/types";

/** "Faça você mesmo": próxima página das capas da loja (ou da categoria) para escolher como fundo. */
export async function loadCoverChoices(
  slug: string,
  productId: string,
  themeId: string | null,
  offset: number,
): Promise<{ covers: CoverChoiceView[]; nextOffset: number | null }> {
  const r = await resolveStore(slug);
  if (r.kind !== "active") return { covers: [], nextOffset: null };
  return listCoverChoices(r.store.id, productId, themeId, offset);
}
