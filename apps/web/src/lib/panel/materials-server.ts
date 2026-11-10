// Leitura dos materiais da loja (via withStore, RLS), na ordem da vendedora.
import "server-only";
import { schema, type Tx, withStore } from "@capaki/db";
import { asc } from "drizzle-orm";
import { mediaUrl } from "@/lib/media";
import type { Material } from "./materials";

export async function selectMaterials(tx: Tx): Promise<Material[]> {
  const rows = await tx
    .select()
    .from(schema.materials)
    .orderBy(asc(schema.materials.position), asc(schema.materials.createdAt));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    colors: r.colors,
    size: r.size,
    wire: r.wire,
    coverType: r.coverType,
    imageKey: r.imageKey,
    imageUrl: mediaUrl(r.imageKey),
    interiorLayout: r.interiorLayout,
    themeId: r.themeId,
  }));
}

export function loadMaterials(storeId: string): Promise<Material[]> {
  return withStore(storeId, selectMaterials);
}

/** Temas das capas (para dizer com qual tema um envelope estampado combina). */
export function loadThemes(
  storeId: string,
): Promise<{ id: string; name: string }[]> {
  return withStore(storeId, (tx) =>
    tx
      .select({ id: schema.themes.id, name: schema.themes.name })
      .from(schema.themes)
      .orderBy(asc(schema.themes.position), asc(schema.themes.name)),
  );
}

/** Produtos da loja (nome), para "Em quais produtos?" ao cadastrar um material. */
export function loadProductNames(
  storeId: string,
): Promise<{ id: string; name: string }[]> {
  return withStore(storeId, (tx) =>
    tx
      .select({ id: schema.products.id, name: schema.products.name })
      .from(schema.products)
      .orderBy(asc(schema.products.position), asc(schema.products.createdAt)),
  );
}
