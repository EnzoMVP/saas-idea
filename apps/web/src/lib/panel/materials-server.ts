// Leitura dos materiais da loja (via withStore, RLS), na ordem da vendedora.
import "server-only";
import { schema, type Tx, withStore } from "@capaki/db";
import { asc } from "drizzle-orm";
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
  }));
}

export function loadMaterials(storeId: string): Promise<Material[]> {
  return withStore(storeId, selectMaterials);
}
