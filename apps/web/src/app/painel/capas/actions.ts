"use server";
// Ações da biblioteca de capas (painel). Toda escrita passa por withStore (RLS) e termina em syncDesigns
// quando muda o que aparece em cada produto.
import { schema, withStore } from "@capaki/db";
import { syncDesigns } from "@capaki/db/catalog";
import { textBoxSchema } from "@capaki/orders";
import {
  clampBackgroundAdjust,
  MAX_TEXT_BOXES,
  pieceGeometry,
} from "@capaki/print-engine";
import { enqueue } from "@capaki/queue";
import { deletePrefix, keys } from "@capaki/storage";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { type FeaturedDesign, getProductDesigns } from "@/lib/catalog/library";

const { coverArts, coverArtThemes, designs, productSizes, themes } = schema;

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; message: string };

const ids = z.array(z.uuid()).min(1).max(1000);

async function run(
  input: unknown,
  parse: z.ZodType,
  fn: (storeId: string, data: never) => Promise<void>,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = parse.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: "Dados inválidos. Recarregue a página." };
  try {
    await fn(store.id, parsed.data as never);
  } catch (err) {
    console.error("[capas]", err);
    return { ok: false, message: "Não foi possível salvar. Tente de novo." };
  }
  revalidatePath("/painel/capas", "layout");
  return { ok: true };
}

// ── Temas das capas ─────────────────────────────────────────────────────────

const assignThemesInput = z.object({
  artIds: ids,
  themeIds: z.array(z.uuid()).max(50),
  mode: z.enum(["add", "remove", "set"]),
});

export async function assignThemes(
  input: z.input<typeof assignThemesInput>,
): Promise<ActionResult> {
  return run(
    input,
    assignThemesInput,
    async (storeId, d: z.output<typeof assignThemesInput>) =>
      withStore(storeId, async (tx) => {
        if (d.mode === "set" || d.mode === "remove")
          await tx
            .delete(coverArtThemes)
            .where(
              and(
                inArray(coverArtThemes.coverArtId, d.artIds),
                d.mode === "remove"
                  ? inArray(coverArtThemes.themeId, d.themeIds)
                  : sql`true`,
              ),
            );
        if ((d.mode === "set" || d.mode === "add") && d.themeIds.length)
          await tx
            .insert(coverArtThemes)
            .values(
              d.artIds.flatMap((coverArtId) =>
                d.themeIds.map((themeId) => ({ storeId, coverArtId, themeId })),
              ),
            )
            .onConflictDoNothing();
      }),
  );
}

// ── Disponibilidade por produto ─────────────────────────────────────────────

const availabilityInput = z.object({
  artIds: ids,
  /** null = todos os produtos (inclusive os criados depois). */
  productIds: z.array(z.uuid()).max(100).nullable(),
});

export async function setAvailability(
  input: z.input<typeof availabilityInput>,
): Promise<ActionResult> {
  return run(
    input,
    availabilityInput,
    async (storeId, d: z.output<typeof availabilityInput>) =>
      withStore(storeId, async (tx) => {
        await tx
          .update(coverArts)
          .set({ productIds: d.productIds })
          .where(inArray(coverArts.id, d.artIds));
        await syncDesigns(tx, storeId);
      }),
  );
}

// ── Apagar ──────────────────────────────────────────────────────────────────

export async function deleteArts(input: {
  artIds: string[];
}): Promise<ActionResult> {
  const parser = z.object({ artIds: ids });
  return run(input, parser, async (storeId, d: z.output<typeof parser>) => {
    // Pedidos guardam cópia do design; apagar a capa não afeta pedidos já feitos (o PDF já existe
    // ou é refeito só "se a capa ainda existir" — §7).
    await withStore(storeId, (tx) =>
      tx.delete(coverArts).where(inArray(coverArts.id, d.artIds)),
    );
    for (const artId of d.artIds)
      await deletePrefix(`${keys.storePrefix(storeId)}/arts/${artId}/`).catch(
        (err) => console.error("[capas] arquivos", artId, err),
      );
  });
}

/** Reprocessa capas com falha (ex.: depois de instalar o leitor de PDF). */
export async function retryArts(input: {
  artIds: string[];
}): Promise<ActionResult> {
  const parser = z.object({ artIds: ids });
  return run(input, parser, async (storeId, d: z.output<typeof parser>) => {
    const rows = await withStore(storeId, (tx) =>
      tx
        .update(coverArts)
        .set({ status: "processing", error: null })
        .where(
          and(inArray(coverArts.id, d.artIds), eq(coverArts.status, "failed")),
        )
        .returning({ id: coverArts.id }),
    );
    for (const r of rows)
      await enqueue("cover-art.process", { storeId, coverArtId: r.id });
  });
}

// ── Temas ───────────────────────────────────────────────────────────────────

const themeName = z
  .string()
  .trim()
  .min(1, "Dê um nome ao tema")
  .max(40, "Nome muito longo");

/** Cria o tema e devolve o id (a tela já abre a escolha de capas dele). */
export async function createTheme(input: {
  name: string;
}): Promise<ActionResult<{ themeId?: string }>> {
  const parser = z.object({ name: themeName });
  let themeId: string | undefined;
  const result = await run(
    input,
    parser,
    async (storeId, d: z.output<typeof parser>) =>
      withStore(storeId, async (tx) => {
        const [max] = await tx
          .select({
            p: sql<number>`coalesce(max(${themes.position}), -1)::int`,
          })
          .from(themes);
        const [row] = await tx
          .insert(themes)
          .values({ storeId, name: d.name, position: (max?.p ?? -1) + 1 })
          .returning({ id: themes.id });
        themeId = row?.id;
      }),
  );
  return result.ok ? { ok: true, themeId } : result;
}

const saveThemeInput = z.object({
  /** null = tema novo. */
  themeId: z.uuid().nullable(),
  name: themeName,
  artIds: z.array(z.uuid()).max(5000),
});

/**
 * Painel do tema: cria ou renomeia o tema e define exatamente quais capas (frente) estão nele,
 * tudo numa transação. Vínculos de contracapas com o tema não são tocados.
 */
export async function saveTheme(
  input: z.input<typeof saveThemeInput>,
): Promise<ActionResult<{ themeId?: string }>> {
  let themeId: string | undefined;
  const result = await run(
    input,
    saveThemeInput,
    async (storeId, d: z.output<typeof saveThemeInput>) =>
      withStore(storeId, async (tx) => {
        if (d.themeId) {
          const [row] = await tx
            .update(themes)
            .set({ name: d.name })
            .where(eq(themes.id, d.themeId))
            .returning({ id: themes.id });
          if (!row) throw new Error("tema não encontrado");
          themeId = row.id;
        } else {
          const [max] = await tx
            .select({
              p: sql<number>`coalesce(max(${themes.position}), -1)::int`,
            })
            .from(themes);
          const [row] = await tx
            .insert(themes)
            .values({ storeId, name: d.name, position: (max?.p ?? -1) + 1 })
            .returning({ id: themes.id });
          if (!row) throw new Error("tema não criado");
          themeId = row.id;
        }
        // Só capas da loja (RLS) e de frente.
        const valid = d.artIds.length
          ? (
              await tx
                .select({ id: coverArts.id })
                .from(coverArts)
                .where(
                  and(
                    inArray(coverArts.id, d.artIds),
                    eq(coverArts.usage, "cover"),
                  ),
                )
            ).map((r) => r.id)
          : [];
        const coverIds = tx
          .select({ id: coverArts.id })
          .from(coverArts)
          .where(eq(coverArts.usage, "cover"));
        await tx
          .delete(coverArtThemes)
          .where(
            and(
              eq(coverArtThemes.themeId, themeId),
              inArray(coverArtThemes.coverArtId, coverIds),
              valid.length
                ? notInArray(coverArtThemes.coverArtId, valid)
                : sql`true`,
            ),
          );
        if (valid.length)
          await tx
            .insert(coverArtThemes)
            .values(
              valid.map((coverArtId) => ({
                storeId,
                coverArtId,
                themeId: themeId as string,
              })),
            )
            .onConflictDoNothing();
      }),
  );
  return result.ok ? { ok: true, themeId } : result;
}

export async function deleteTheme(input: {
  themeId: string;
}): Promise<ActionResult> {
  const parser = z.object({ themeId: z.uuid() });
  return run(input, parser, async (storeId, d: z.output<typeof parser>) =>
    withStore(storeId, async (tx) => {
      await tx.delete(themes).where(eq(themes.id, d.themeId));
    }),
  );
}

export async function reorderThemes(input: {
  themeIds: string[];
}): Promise<ActionResult> {
  const parser = z.object({ themeIds: z.array(z.uuid()).max(200) });
  return run(input, parser, async (storeId, d: z.output<typeof parser>) =>
    withStore(storeId, async (tx) => {
      for (const [position, id] of d.themeIds.entries())
        await tx.update(themes).set({ position }).where(eq(themes.id, id));
    }),
  );
}

// ── Destaques por produto ───────────────────────────────────────────────────

const featuredInput = z.object({
  productId: z.uuid(),
  /** Ordem final dos destaques (primeiro = aparece primeiro na loja). */
  designIds: z.array(z.uuid()).max(60),
});

export async function setFeatured(
  input: z.input<typeof featuredInput>,
): Promise<ActionResult> {
  return run(
    input,
    featuredInput,
    async (_storeId, d: z.output<typeof featuredInput>) =>
      withStore(_storeId, async (tx) => {
        await tx
          .update(designs)
          .set({ featuredPosition: null })
          .where(
            and(
              eq(designs.productId, d.productId),
              d.designIds.length
                ? notInArray(designs.id, d.designIds)
                : sql`true`,
            ),
          );
        for (const [position, id] of d.designIds.entries())
          await tx
            .update(designs)
            .set({ featuredPosition: position })
            .where(and(eq(designs.id, id), eq(designs.productId, d.productId)));
      }),
  );
}

/** Modelos ativos de um produto, destaques primeiro (para o editor de destaques). */
export async function listProductDesigns(input: {
  productId: string;
}): Promise<FeaturedDesign[]> {
  const { store } = await requireSeller();
  const productId = z.uuid().parse(input.productId);
  return getProductDesigns(store.id, productId);
}

// ── Enquadramento manual por tamanho ────────────────────────────────────────

const adjustInput = z.object({
  designId: z.uuid(),
  sizeId: z.uuid(),
  /** null = volta ao enquadramento automático. */
  adjust: z
    .object({
      zoom: z.number().min(1).max(10),
      offsetX: z.number().min(-1000).max(1000),
      offsetY: z.number().min(-1000).max(1000),
    })
    .nullable(),
});

export async function saveAdjust(
  input: z.input<typeof adjustInput>,
): Promise<ActionResult> {
  return run(
    input,
    adjustInput,
    async (storeId, d: z.output<typeof adjustInput>) =>
      withStore(storeId, async (tx) => {
        const [row] = await tx
          .select({
            adjustBySize: designs.adjustBySize,
            pixelWidth: coverArts.pixelWidth,
            pixelHeight: coverArts.pixelHeight,
            productId: designs.productId,
          })
          .from(designs)
          .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
          .where(eq(designs.id, d.designId));
        if (!row?.pixelWidth || !row.pixelHeight)
          throw new Error("modelo sem imagem pronta");
        const [size] = await tx
          .select({ printSpec: productSizes.printSpec })
          .from(productSizes)
          .where(
            and(
              eq(productSizes.id, d.sizeId),
              eq(productSizes.productId, row.productId),
            ),
          );
        if (!size) throw new Error("tamanho de outro produto");
        const next = { ...row.adjustBySize };
        if (d.adjust)
          // Mesmo limite do editor: nunca deixa área sem imagem.
          next[d.sizeId] = clampBackgroundAdjust(
            { width: row.pixelWidth, height: row.pixelHeight },
            pieceGeometry(size.printSpec, "front").printBox,
            d.adjust,
          );
        else delete next[d.sizeId];
        await tx
          .update(designs)
          .set({ adjustBySize: next })
          .where(eq(designs.id, d.designId));
      }),
  );
}

// ── Layout de texto de um modelo (§6.6) ─────────────────────────────────────

const designLayoutInput = z.object({
  designId: z.uuid(),
  /** Só as caixas de texto: o fundo do modelo é sempre a capa. null = volta ao layout padrão do produto. */
  textBoxes: z.array(textBoxSchema).max(MAX_TEXT_BOXES).nullable(),
});

export async function saveDesignLayout(
  input: z.input<typeof designLayoutInput>,
): Promise<ActionResult> {
  return run(
    input,
    designLayoutInput,
    async (storeId, d: z.output<typeof designLayoutInput>) =>
      withStore(storeId, async (tx) => {
        const updated = await tx
          .update(designs)
          .set({ textLayout: d.textBoxes })
          .where(eq(designs.id, d.designId))
          .returning({ id: designs.id });
        if (updated.length === 0) throw new Error("modelo não encontrado");
      }),
  );
}
