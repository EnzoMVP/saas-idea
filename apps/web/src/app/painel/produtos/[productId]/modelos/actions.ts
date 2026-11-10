"use server";
// Modelos prontos do produto (§6.6): a vendedora monta cada um (nome, categoria, capa, arame e textos).
import { schema, withStore } from "@capaki/db";
import { checkHiddenOptions } from "@capaki/domain";
import { textBoxSchema } from "@capaki/orders";
import { MAX_TEXT_BOXES } from "@capaki/print-engine";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { listCoverChoices } from "@/lib/storefront/catalog";
import type { CoverChoiceView } from "@/lib/storefront/types";

const { designs, coverArts, coverArtThemes, optionGroups, options, products } =
  schema;

export type ModelActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; message: string };

/** Capas da biblioteca disponíveis no produto (opcionalmente de uma categoria), página a página. */
export async function loadModelCovers(input: {
  productId: string;
  themeId: string | null;
  offset: number;
}): Promise<{ covers: CoverChoiceView[]; nextOffset: number | null }> {
  const { store } = await requireSeller();
  const d = z
    .object({
      productId: z.uuid(),
      themeId: z.uuid().nullable(),
      offset: z.number().int().min(0),
    })
    .parse(input);
  return listCoverChoices(store.id, d.productId, d.themeId, d.offset);
}

const saveInput = z.object({
  productId: z.uuid(),
  /** null = modelo novo. */
  designId: z.uuid().nullable(),
  name: z
    .string()
    .trim()
    .min(1, "Dê um nome ao modelo.")
    .max(60, "Nome com até 60 letras."),
  themeId: z.uuid().nullable(),
  coverArtId: z.uuid({ message: "Escolha a capa do modelo." }),
  wireOptionId: z.uuid().nullable(),
  /** Opções do produto que a cliente não pode escolher neste modelo (desmarcadas). */
  hiddenOptionIds: z.array(z.uuid()).max(300).default([]),
  textBoxes: z.array(textBoxSchema).max(MAX_TEXT_BOXES),
});

class UserError extends Error {}

export async function saveModel(
  input: z.input<typeof saveInput>,
): Promise<ModelActionResult<{ designId: string }>> {
  const { store } = await requireSeller();
  const parsed = saveInput.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Dados inválidos. Recarregue.",
    };
  const d = parsed.data;
  try {
    const designId = await withStore(store.id, async (tx) => {
      const [product] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, d.productId));
      if (!product) throw new UserError("Produto não encontrado.");

      const [art] = await tx
        .select({ id: coverArts.id })
        .from(coverArts)
        .where(
          and(
            eq(coverArts.id, d.coverArtId),
            eq(coverArts.status, "ready"),
            eq(coverArts.usage, "cover"),
            sql`(${coverArts.productIds} is null or ${d.productId}::uuid = any(${coverArts.productIds}))`,
          ),
        );
      if (!art)
        throw new UserError(
          "Esta capa não está disponível neste produto. Escolha outra.",
        );

      if (d.themeId) {
        const [theme] = await tx
          .select({ id: schema.themes.id })
          .from(schema.themes)
          .where(eq(schema.themes.id, d.themeId));
        if (!theme) throw new UserError("Categoria não encontrada.");
      }

      const optionDefaults: Record<string, string> = {};
      if (d.wireOptionId) {
        const [opt] = await tx
          .select({ groupId: options.groupId })
          .from(options)
          .innerJoin(optionGroups, eq(optionGroups.id, options.groupId))
          .where(
            and(
              eq(options.id, d.wireOptionId),
              eq(optionGroups.productId, d.productId),
              eq(optionGroups.kind, "wire"),
            ),
          );
        if (!opt) throw new UserError("Arame não encontrado neste produto.");
        optionDefaults[opt.groupId] = d.wireOptionId;
      }

      // O que a cliente troca neste modelo: o que a vendedora desmarcou, dentro dos materiais do produto.
      const productGroups = await tx
        .select({
          id: optionGroups.id,
          name: optionGroups.name,
          kind: optionGroups.kind,
        })
        .from(optionGroups)
        .where(eq(optionGroups.productId, d.productId));
      const productOptions = productGroups.length
        ? await tx
            .select({ id: options.id, groupId: options.groupId })
            .from(options)
            .where(
              and(
                inArray(
                  options.groupId,
                  productGroups.map((g) => g.id),
                ),
                eq(options.active, true),
              ),
            )
        : [];
      const hidden = checkHiddenOptions(
        productGroups.map((g) => ({
          ...g,
          options: productOptions.filter((o) => o.groupId === g.id),
        })),
        d.hiddenOptionIds,
        optionDefaults,
      );
      if (!hidden.ok) throw new UserError(hidden.message);

      const values = {
        name: d.name,
        themeId: d.themeId,
        coverArtId: d.coverArtId,
        optionDefaults,
        hiddenOptionIds: hidden.hiddenOptionIds,
        textLayout: d.textBoxes,
      };
      let id: string;
      if (d.designId) {
        const [prev] = await tx
          .select({ coverArtId: designs.coverArtId })
          .from(designs)
          .where(
            and(eq(designs.id, d.designId), eq(designs.productId, d.productId)),
          );
        if (!prev) throw new UserError("Modelo não encontrado.");
        await tx
          .update(designs)
          .set({
            ...values,
            // Enquadramento manual era da capa anterior.
            ...(prev.coverArtId !== d.coverArtId ? { adjustBySize: {} } : {}),
          })
          .where(eq(designs.id, d.designId));
        id = d.designId;
      } else {
        const [row] = await tx
          .insert(designs)
          .values({ storeId: store.id, productId: d.productId, ...values })
          .returning({ id: designs.id });
        if (!row) throw new Error("insert designs");
        id = row.id;
      }
      // A capa entra na categoria: "Explorar todas as capas da categoria" mostra ela também.
      if (d.themeId)
        await tx
          .insert(coverArtThemes)
          .values({
            storeId: store.id,
            coverArtId: d.coverArtId,
            themeId: d.themeId,
          })
          .onConflictDoNothing();
      return id;
    });
    revalidatePath(`/painel/produtos/${d.productId}`, "layout");
    return { ok: true, designId };
  } catch (err) {
    if (err instanceof UserError) return { ok: false, message: err.message };
    console.error("[modelos]", err);
    return { ok: false, message: "Não foi possível salvar. Tente de novo." };
  }
}

const idInput = z.object({ productId: z.uuid(), designId: z.uuid() });

/** Põe ou tira o modelo da loja (sem apagar). */
export async function setModelActive(
  input: z.input<typeof idInput> & { active: boolean },
): Promise<ModelActionResult> {
  const { store } = await requireSeller();
  const d = idInput.extend({ active: z.boolean() }).safeParse(input);
  if (!d.success) return { ok: false, message: "Dados inválidos." };
  const updated = await withStore(store.id, (tx) =>
    tx
      .update(designs)
      .set({ active: d.data.active })
      .where(
        and(
          eq(designs.id, d.data.designId),
          eq(designs.productId, d.data.productId),
        ),
      )
      .returning({ id: designs.id }),
  );
  if (updated.length === 0)
    return { ok: false, message: "Modelo não encontrado." };
  revalidatePath(`/painel/produtos/${d.data.productId}`, "layout");
  return { ok: true };
}

/** Apaga o modelo. Pedidos guardam a cópia do design: nada muda neles. */
export async function deleteModel(
  input: z.input<typeof idInput>,
): Promise<ModelActionResult> {
  const { store } = await requireSeller();
  const d = idInput.safeParse(input);
  if (!d.success) return { ok: false, message: "Dados inválidos." };
  await withStore(store.id, (tx) =>
    tx
      .delete(designs)
      .where(
        and(
          eq(designs.id, d.data.designId),
          eq(designs.productId, d.data.productId),
        ),
      ),
  );
  revalidatePath(`/painel/produtos/${d.data.productId}`, "layout");
  return { ok: true };
}
