// Resolução do slug da loja pública. Usa a conexão de sistema SÓ para achar a loja pelo slug
// (antes de saber o store_id); todo o resto dos dados vem por `withStore` (catalog.ts).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { isStoreOnline, RESERVED_SLUGS } from "@capaki/domain";
import { and, eq, gt } from "drizzle-orm";
import { cache } from "react";
import { mediaUrl } from "@/lib/media";
import { isDemoStoreSlug } from "./demo";
import type { PublicStore } from "./types";

export type StoreRow = typeof schema.stores.$inferSelect;

export type StoreResolution =
  | { kind: "active"; store: StoreRow }
  /** Fora do ar: suspensa pelo admin ou conta encerrada pela vendedora (§7, §9). */
  | { kind: "suspended"; store: StoreRow }
  /** Slug antigo (até 90 dias) ou com maiúsculas: redirecionar permanentemente. */
  | { kind: "redirect"; slug: string }
  | { kind: "not_found" };

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export const resolveStore = cache(
  async (rawSlug: string): Promise<StoreResolution> => {
    let slug: string;
    try {
      slug = decodeURIComponent(rawSlug).toLowerCase();
    } catch {
      return { kind: "not_found" };
    }
    if (!SLUG_RE.test(slug) || RESERVED_SLUGS.includes(slug))
      return { kind: "not_found" };
    const db = getSystemDb();
    const [store] = await db
      .select()
      .from(schema.stores)
      .where(eq(schema.stores.slug, slug));
    if (store) {
      if (slug !== rawSlug) return { kind: "redirect", slug };
      // Suspensa pelo admin ou conta encerrada pela vendedora: fora do ar (mesma página).
      return isStoreOnline(store)
        ? { kind: "active", store }
        : { kind: "suspended", store };
    }
    const [moved] = await db
      .select({ slug: schema.stores.slug })
      .from(schema.storeSlugRedirects)
      .innerJoin(
        schema.stores,
        eq(schema.stores.id, schema.storeSlugRedirects.storeId),
      )
      .where(
        and(
          eq(schema.storeSlugRedirects.oldSlug, slug),
          gt(schema.storeSlugRedirects.expiresAt, new Date()),
        ),
      );
    return moved
      ? { kind: "redirect", slug: moved.slug }
      : { kind: "not_found" };
  },
);

export const toPublicStore = cache(
  async (store: StoreRow): Promise<PublicStore> => ({
    id: store.id,
    slug: store.slug,
    name: store.name,
    whatsapp: store.whatsapp,
    avatarUrl: mediaUrl(store.avatarKey, store.updatedAt),
    bannerUrl: mediaUrl(store.bannerKey, store.updatedAt),
    demo: isDemoStoreSlug(store.slug),
  }),
);

/** Loja pública por id (página de acompanhamento, que chega pelo token e não pelo slug). */
export async function publicStoreById(
  storeId: string,
): Promise<PublicStore | null> {
  const [store] = await getSystemDb()
    .select()
    .from(schema.stores)
    .where(eq(schema.stores.id, storeId));
  return store ? toPublicStore(store) : null;
}
