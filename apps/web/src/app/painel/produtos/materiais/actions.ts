"use server";
// Server Actions dos materiais da vendedora (tamanhos, tipos de capa, arames...). Tudo via withStore (RLS da loja).
import { schema, type Tx, withStore } from "@capaki/db";
import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSeller } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";
import {
  type MaterialInput,
  type MaterialKind,
  materialInputSchema,
  materialInputsSchema,
} from "@/lib/panel/materials";
import { firstIssue } from "@/lib/panel/product-input";

const { materials } = schema;

function refresh() {
  revalidatePath("/painel/produtos/materiais");
  revalidatePath("/painel/produtos/novo");
}

/** Colunas gravadas para cada tipo (zera as que não se aplicam). */
function columns(input: MaterialInput) {
  return {
    kind: input.kind,
    name: input.name,
    colors: "colors" in input ? input.colors : [],
    size: input.kind === "size" ? input.size : null,
    wire: input.kind === "wire" ? input.wire : null,
    coverType: input.kind === "cover_type" ? input.coverType : null,
  };
}

async function nextPosition(tx: Tx, kind: MaterialKind): Promise<number> {
  const [row] = await tx
    .select({ p: max(materials.position) })
    .from(materials)
    .where(eq(materials.kind, kind));
  return (row?.p ?? -1) + 1;
}

/** Adiciona um ou vários materiais (ex.: A5 e A6 de uma vez). */
export async function createMaterials(raw: unknown): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = materialInputsSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  await withStore(store.id, async (tx) => {
    const positions = new Map<MaterialKind, number>();
    for (const input of parsed.data) {
      const position =
        positions.get(input.kind) ?? (await nextPosition(tx, input.kind));
      positions.set(input.kind, position + 1);
      await tx
        .insert(materials)
        .values({ storeId: store.id, position, ...columns(input) });
    }
  });
  refresh();
  return { ok: true };
}

export async function updateMaterial(
  materialId: string,
  raw: unknown,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = materialInputSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const updated = await withStore(store.id, (tx) =>
    tx
      .update(materials)
      .set(columns(parsed.data))
      // O tipo não muda na edição: um arame continua arame.
      .where(
        and(eq(materials.id, materialId), eq(materials.kind, parsed.data.kind)),
      )
      .returning({ id: materials.id }),
  );
  if (updated.length === 0) return fail("Material não encontrado.");
  refresh();
  return { ok: true };
}

/** Apagar o material não mexe nos produtos já criados com ele (eles guardam uma cópia). */
export async function deleteMaterial(
  materialId: string,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const deleted = await withStore(store.id, (tx) =>
    tx
      .delete(materials)
      .where(eq(materials.id, materialId))
      .returning({ id: materials.id }),
  );
  if (deleted.length === 0) return fail("Material não encontrado.");
  refresh();
  return { ok: true };
}
