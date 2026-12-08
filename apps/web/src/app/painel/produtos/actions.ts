"use server";
// Server Actions de produtos: produto, tamanhos (gabarito + preço), grupos de opções e opções.
// Toda leitura/escrita passa por withStore (RLS da loja). Nada confia em ids vindos do navegador sem checar.
import { schema, type Tx, withStore } from "@capaki/db";
import { type DesignRules, READY_TEXT_MODES } from "@capaki/domain";
import { textBoxSchema } from "@capaki/orders";
import { type BackCover, MAX_TEXT_BOXES } from "@capaki/print-engine";
import { and, asc, eq, inArray, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";
import {
  isOptionMaterial,
  type ProductGroupSnapshot,
  planMaterialForProduct,
} from "@/lib/panel/material-plan";
import {
  type BuiltOption,
  buildProductFromMaterials,
  type Material,
  productFromMaterialsSchema,
} from "@/lib/panel/materials";
import { selectMaterials } from "@/lib/panel/materials-server";
import {
  type BackCoverInput,
  firstIssue,
  type GroupInput,
  groupInputSchema,
  hasColor,
  type OptionInput,
  optionInputSchema,
  type ProductDetailsInput,
  productDetailsSchema,
  type SizeInput,
  sizeInputSchema,
  suggestedGroupsSchema,
} from "@/lib/panel/product-input";
import { resolveSheet } from "@/lib/panel/size-spec";
import { isStoreImageKey } from "@/lib/panel/storage-keys";
import { markOnboarding } from "@/lib/panel/store-data";
import { startTrialSafely } from "@/lib/trial/start";

const { products, productSizes, optionGroups, options, coverArts, themes } =
  schema;

function refresh(productId?: string) {
  revalidatePath("/painel", "layout");
  if (productId) revalidatePath(`/painel/produtos/${productId}`);
}

/** Valida o tamanho e força a folha certa (A4 → A3 quando não cabe). */
function prepareSize(
  raw: unknown,
): { ok: true; size: SizeInput } | { ok: false; error: string } {
  const parsed = sizeInputSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const fit = resolveSheet(parsed.data.spec);
  if (fit.status === "too_big")
    return fail(
      "Este tamanho não cabe nem numa folha A3. Diminua as medidas ou a sangria/dobra.",
    );
  return { ok: true, size: { ...parsed.data, spec: fit.spec } };
}

async function ownProduct(tx: Tx, productId: string) {
  const [row] = await tx
    .select()
    .from(products)
    .where(eq(products.id, productId));
  return row ?? null;
}

async function ownGroup(tx: Tx, groupId: string) {
  const [row] = await tx
    .select()
    .from(optionGroups)
    .where(eq(optionGroups.id, groupId));
  return row ?? null;
}

async function nextPosition(
  tx: Tx,
  table:
    | typeof products
    | typeof productSizes
    | typeof optionGroups
    | typeof options,
  where?: ReturnType<typeof eq>,
): Promise<number> {
  const [row] = await tx
    .select({ p: max(table.position) })
    .from(table)
    .where(where);
  return (row?.p ?? -1) + 1;
}

/** Contracapa "arte da biblioteca": completa o tamanho em pixels a partir da capa (usage = back). */
async function resolveBackCover(
  tx: Tx,
  input: BackCoverInput | null | undefined,
): Promise<
  { ok: true; value: BackCover | null } | { ok: false; error: string }
> {
  if (!input) return { ok: true, value: null };
  if (input.kind !== "art") return { ok: true, value: input };
  const [art] = await tx
    .select()
    .from(coverArts)
    .where(and(eq(coverArts.id, input.artId), eq(coverArts.usage, "back")));
  if (!art?.pixelWidth || !art.pixelHeight)
    return fail("Arte de contracapa não encontrada ou ainda processando.");
  return {
    ok: true,
    value: {
      kind: "art",
      artId: art.id,
      pixelSize: { width: art.pixelWidth, height: art.pixelHeight },
    },
  };
}

/** O tema escolhido para o envelope tem que ser desta loja (RLS: só enxerga os dela). */
async function ownTheme(tx: Tx, themeId: string | null | undefined) {
  if (!themeId) return true;
  const [row] = await tx
    .select({ id: themes.id })
    .from(themes)
    .where(eq(themes.id, themeId));
  return !!row;
}

async function insertOption(
  tx: Tx,
  storeId: string,
  group: { id: string; kind: GroupInput["kind"] },
  input: BuiltOption,
  position: number,
): Promise<ActionResult<{ optionId: string }>> {
  if (hasColor(group.kind) && !input.colorHex) return fail("Escolha a cor.");
  if (group.kind === "envelope" && !(await ownTheme(tx, input.themeId)))
    return fail("Tema não encontrado.");
  let backCover: BackCover | null = null;
  if (group.kind === "back_cover") {
    const resolved = await resolveBackCover(
      tx,
      input.backCover ?? { kind: "same_as_front" },
    );
    if (!resolved.ok) return resolved;
    backCover = resolved.value;
  }
  const [row] = await tx
    .insert(options)
    .values({
      storeId,
      groupId: group.id,
      name: input.name,
      colorHex: hasColor(group.kind) ? (input.colorHex ?? null) : null,
      wire: group.kind === "wire" ? (input.wire ?? null) : null,
      backCover,
      // Imagens vindas dos materiais (chaves já gravadas no servidor, nunca do navegador).
      spreadImageKey:
        group.kind === "interior" ? (input.spreadImageKey ?? null) : null,
      patternImageKey:
        group.kind === "envelope" ? (input.patternImageKey ?? null) : null,
      interiorLayout:
        group.kind === "interior" ? (input.interiorLayout ?? null) : null,
      themeId: group.kind === "envelope" ? (input.themeId ?? null) : null,
      position,
    })
    .returning({ id: options.id });
  if (!row) return fail("Não deu para salvar a opção.");
  return { ok: true, optionId: row.id };
}

// ── Produto ────────────────────────────────────────────────────────────────────

/** Grava produto + tamanhos (o primeiro é o padrão) + grupos de opções. */
async function insertProduct(
  tx: Tx,
  storeId: string,
  details: ProductDetailsInput,
  sizes: SizeInput[],
  groups: (GroupInput & { options: BuiltOption[] })[],
): Promise<ActionResult<{ productId: string }>> {
  const [product] = await tx
    .insert(products)
    .values({
      storeId,
      name: details.name,
      kind: details.kind,
      description: details.description || null,
      position: await nextPosition(tx, products),
    })
    .returning({ id: products.id });
  if (!product) return fail("Não deu para criar o produto.");
  for (const [position, size] of sizes.entries()) {
    await tx.insert(productSizes).values({
      storeId,
      productId: product.id,
      label: size.label,
      presetKey: size.presetKey,
      printSpec: size.spec,
      priceCents: size.priceCents,
      isDefault: position === 0,
      position,
    });
  }
  if (groups.length > 0) {
    const created = await insertGroups(tx, storeId, product.id, groups);
    if (!created.ok) return created;
  }
  return { ok: true, productId: product.id };
}

/** Produto montado a partir dos materiais da vendedora (spec §6.4.1). */
export async function createProductFromMaterials(input: {
  details: ProductDetailsInput;
  selection: unknown;
  /** Grupos sugeridos que não vêm de materiais (contracapa, calendário...). */
  extraGroups?: unknown;
}): Promise<ActionResult<{ productId: string }>> {
  const { store } = await requireSeller();
  const details = productDetailsSchema.safeParse(input.details);
  if (!details.success) return fail(firstIssue(details.error));
  const selection = productFromMaterialsSchema.safeParse(input.selection);
  if (!selection.success) return fail(firstIssue(selection.error));
  const extra = suggestedGroupsSchema.safeParse(input.extraGroups ?? []);
  if (!extra.success) return fail(firstIssue(extra.error));

  const result = await withStore(store.id, async (tx) => {
    const built = buildProductFromMaterials(
      await selectMaterials(tx),
      selection.data,
    );
    if (!built.ok) return built;
    const groups = [...built.groups, ...extra.data];
    if (groups.length > 10) return fail("Até 10 grupos de opções por produto.");
    return insertProduct(tx, store.id, details.data, built.sizes, groups);
  });
  if (result.ok) {
    await markOnboarding(store.id, { productDone: true, optionsDone: true });
    await startTrialSafely(store.id);
    refresh();
  }
  return result;
}

export async function updateProduct(
  productId: string,
  details: ProductDetailsInput,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = productDetailsSchema.safeParse(details);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const updated = await withStore(store.id, (tx) =>
    tx
      .update(products)
      .set({
        name: parsed.data.name,
        kind: parsed.data.kind,
        description: parsed.data.description || null,
      })
      .where(eq(products.id, productId))
      .returning({ id: products.id }),
  );
  if (updated.length === 0) return fail("Produto não encontrado.");
  refresh(productId);
  return { ok: true };
}

const defaultLayoutSchema = z.array(textBoxSchema).max(MAX_TEXT_BOXES);

/** Layout padrão do texto: vale para todos os modelos prontos do produto. */
export async function saveDefaultLayout(
  productId: string,
  textBoxes: unknown,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = defaultLayoutSchema.safeParse(textBoxes);
  if (!parsed.success)
    return fail(`Até ${MAX_TEXT_BOXES} caixas de texto, com textos curtos.`);
  const updated = await withStore(store.id, (tx) =>
    tx
      .update(products)
      .set({ defaultTextLayout: parsed.data })
      .where(eq(products.id, productId))
      .returning({ id: products.id }),
  );
  if (updated.length === 0) return fail("Produto não encontrado.");
  refresh(productId);
  return { ok: true };
}

const designRulesSchema = z.object({
  texts: z.enum(READY_TEXT_MODES),
  coverAdjust: z.boolean(),
  fixedGroupIds: z.array(z.uuid()).max(100),
});

/**
 * O que a cliente pode mudar nos modelos prontos do produto. Todos os modelos herdam (§6.6).
 * Grupos fixos só valem se forem deste produto.
 */
export async function saveDesignRules(
  productId: string,
  raw: unknown,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = designRulesSchema.safeParse(raw);
  if (!parsed.success) return fail("Não conseguimos salvar. Tente de novo.");
  const saved = await withStore(store.id, async (tx) => {
    const groups = await tx
      .select({ id: optionGroups.id })
      .from(optionGroups)
      .where(eq(optionGroups.productId, productId));
    const own = new Set(groups.map((g) => g.id));
    const rules: DesignRules = {
      texts: parsed.data.texts,
      coverAdjust: parsed.data.coverAdjust,
      fixedGroupIds: parsed.data.fixedGroupIds.filter((id) => own.has(id)),
    };
    return tx
      .update(products)
      .set({ designRules: rules })
      .where(eq(products.id, productId))
      .returning({ id: products.id });
  });
  if (saved.length === 0) return fail("Produto não encontrado.");
  refresh(productId);
  return { ok: true };
}

/** Arquivar (some da loja, nada é apagado) ou reativar. */
export async function setProductActive(
  productId: string,
  active: boolean,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const updated = await withStore(store.id, (tx) =>
    tx
      .update(products)
      .set({ active })
      .where(eq(products.id, productId))
      .returning({ id: products.id }),
  );
  if (updated.length === 0) return fail("Produto não encontrado.");
  refresh(productId);
  revalidatePath("/painel/produtos");
  return { ok: true };
}

export async function setProductPhoto(
  productId: string,
  key: string | null,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (key && !isStoreImageKey(store.id, key, "product", productId))
    return fail("Imagem inválida.");
  await withStore(store.id, (tx) =>
    tx
      .update(products)
      // Foto é uma das 3 escolhas de capa (§6.6): enviar foto desmarca o modelo escolhido.
      .set(key ? { photoKey: key, featuredDesignId: null } : { photoKey: null })
      .where(eq(products.id, productId)),
  );
  refresh(productId);
  return { ok: true };
}

/**
 * Capa do produto na loja (§6.6): um dos modelos do produto (tira a foto) ou null = automática
 * (o primeiro modelo; também tira a foto).
 */
export async function setProductCoverDesign(
  productId: string,
  designId: string | null,
): Promise<ActionResult> {
  if (designId && !/^[0-9a-f-]{36}$/i.test(designId))
    return fail("Modelo não encontrado neste produto.");
  const { store } = await requireSeller();
  const res = await withStore(store.id, async (tx) => {
    if (designId) {
      const [design] = await tx
        .select({ id: schema.designs.id })
        .from(schema.designs)
        .where(
          and(
            eq(schema.designs.id, designId),
            eq(schema.designs.productId, productId),
          ),
        );
      if (!design) return "design";
    }
    const updated = await tx
      .update(products)
      .set({ featuredDesignId: designId, photoKey: null })
      .where(eq(products.id, productId))
      .returning({ id: products.id });
    return updated.length ? "ok" : "product";
  });
  if (res === "design") return fail("Modelo não encontrado neste produto.");
  if (res === "product") return fail("Produto não encontrado.");
  refresh(productId);
  return { ok: true };
}

export async function moveProduct(
  productId: string,
  direction: -1 | 1,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  await withStore(store.id, async (tx) => {
    const rows = await tx
      .select({ id: products.id })
      .from(products)
      .orderBy(asc(products.position), asc(products.createdAt));
    await swapPositions(tx, products, rows, productId, direction);
  });
  revalidatePath("/painel/produtos");
  return { ok: true };
}

// ── Tamanhos ───────────────────────────────────────────────────────────────────

export async function addSize(
  productId: string,
  raw: SizeInput,
): Promise<ActionResult<{ sizeId: string }>> {
  const { store } = await requireSeller();
  const size = prepareSize(raw);
  if (!size.ok) return size;
  const result = await withStore(store.id, async (tx) => {
    if (!(await ownProduct(tx, productId)))
      return fail("Produto não encontrado.");
    const [row] = await tx
      .insert(productSizes)
      .values({
        storeId: store.id,
        productId,
        label: size.size.label,
        presetKey: size.size.presetKey,
        printSpec: size.size.spec,
        priceCents: size.size.priceCents,
        position: await nextPosition(
          tx,
          productSizes,
          eq(productSizes.productId, productId),
        ),
      })
      .returning({ id: productSizes.id });
    if (!row) return fail("Não deu para salvar o tamanho.");
    return { ok: true as const, sizeId: row.id };
  });
  refresh(productId);
  return result;
}

export async function updateSize(
  sizeId: string,
  raw: SizeInput,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const size = prepareSize(raw);
  if (!size.ok) return size;
  const updated = await withStore(store.id, (tx) =>
    tx
      .update(productSizes)
      .set({
        label: size.size.label,
        presetKey: size.size.presetKey,
        printSpec: size.size.spec,
        priceCents: size.size.priceCents,
      })
      .where(eq(productSizes.id, sizeId))
      .returning({ productId: productSizes.productId }),
  );
  if (updated.length === 0) return fail("Tamanho não encontrado.");
  refresh(updated[0]?.productId);
  return { ok: true };
}

export async function deleteSize(sizeId: string): Promise<ActionResult> {
  const { store } = await requireSeller();
  const result = await withStore(store.id, async (tx) => {
    const [size] = await tx
      .select()
      .from(productSizes)
      .where(eq(productSizes.id, sizeId));
    if (!size) return fail("Tamanho não encontrado.");
    const siblings = await tx
      .select({ id: productSizes.id })
      .from(productSizes)
      .where(eq(productSizes.productId, size.productId))
      .orderBy(asc(productSizes.position));
    if (siblings.length <= 1)
      return fail("O produto precisa de pelo menos um tamanho.");
    await tx.delete(productSizes).where(eq(productSizes.id, sizeId));
    if (size.isDefault) {
      const next = siblings.find((s) => s.id !== sizeId);
      if (next)
        await tx
          .update(productSizes)
          .set({ isDefault: true })
          .where(eq(productSizes.id, next.id));
    }
    return { ok: true as const, productId: size.productId };
  });
  if (result.ok) refresh(result.productId);
  return result.ok ? { ok: true } : result;
}

export async function setDefaultSize(sizeId: string): Promise<ActionResult> {
  const { store } = await requireSeller();
  const productId = await withStore(store.id, async (tx) => {
    const [size] = await tx
      .select({ productId: productSizes.productId })
      .from(productSizes)
      .where(eq(productSizes.id, sizeId));
    if (!size) return null;
    await tx
      .update(productSizes)
      .set({ isDefault: false })
      .where(eq(productSizes.productId, size.productId));
    await tx
      .update(productSizes)
      .set({ isDefault: true })
      .where(eq(productSizes.id, sizeId));
    return size.productId;
  });
  if (!productId) return fail("Tamanho não encontrado.");
  refresh(productId);
  return { ok: true };
}

export async function moveSize(
  sizeId: string,
  direction: -1 | 1,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const productId = await withStore(store.id, async (tx) => {
    const [size] = await tx
      .select({ productId: productSizes.productId })
      .from(productSizes)
      .where(eq(productSizes.id, sizeId));
    if (!size) return null;
    const rows = await tx
      .select({ id: productSizes.id })
      .from(productSizes)
      .where(eq(productSizes.productId, size.productId))
      .orderBy(asc(productSizes.position), asc(productSizes.createdAt));
    await swapPositions(tx, productSizes, rows, sizeId, direction);
    return size.productId;
  });
  if (productId) refresh(productId);
  return { ok: true };
}

// ── Grupos de opções ───────────────────────────────────────────────────────────

async function insertGroups(
  tx: Tx,
  storeId: string,
  productId: string,
  groups: (GroupInput & { options: BuiltOption[] })[],
): Promise<ActionResult> {
  let position = await nextPosition(
    tx,
    optionGroups,
    eq(optionGroups.productId, productId),
  );
  for (const group of groups) {
    const [row] = await tx
      .insert(optionGroups)
      .values({
        storeId,
        productId,
        name: group.name,
        kind: group.kind,
        position: position++,
      })
      .returning({ id: optionGroups.id });
    if (!row) return fail("Não deu para salvar o grupo.");
    let firstId: string | null = null;
    for (const [index, option] of group.options.entries()) {
      const created = await insertOption(
        tx,
        storeId,
        { id: row.id, kind: group.kind },
        option,
        index,
      );
      if (!created.ok) return created;
      firstId ??= created.optionId;
    }
    if (firstId)
      await tx
        .update(optionGroups)
        .set({ defaultOptionId: firstId })
        .where(eq(optionGroups.id, row.id));
  }
  return { ok: true };
}

/** Cria vários grupos com opções de uma vez (sugestões do primeiro uso). */
export async function createGroupsWithOptions(
  productId: string,
  raw: unknown,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = suggestedGroupsSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const result = await withStore(store.id, async (tx) => {
    if (!(await ownProduct(tx, productId)))
      return fail("Produto não encontrado.");
    return insertGroups(tx, store.id, productId, parsed.data);
  });
  if (result.ok) {
    await markOnboarding(store.id, { optionsDone: true });
    refresh(productId);
  }
  return result;
}

export async function addGroup(
  productId: string,
  input: GroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const { store } = await requireSeller();
  const parsed = groupInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const result = await withStore(store.id, async (tx) => {
    if (!(await ownProduct(tx, productId)))
      return fail("Produto não encontrado.");
    const [row] = await tx
      .insert(optionGroups)
      .values({
        storeId: store.id,
        productId,
        name: parsed.data.name,
        kind: parsed.data.kind,
        position: await nextPosition(
          tx,
          optionGroups,
          eq(optionGroups.productId, productId),
        ),
      })
      .returning({ id: optionGroups.id });
    if (!row) return fail("Não deu para salvar o grupo.");
    return { ok: true as const, groupId: row.id };
  });
  if (result.ok) {
    await markOnboarding(store.id, { optionsDone: true });
    refresh(productId);
  }
  return result;
}

export async function renameGroup(
  groupId: string,
  name: string,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = groupInputSchema.shape.name.safeParse(name);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const rows = await withStore(store.id, (tx) =>
    tx
      .update(optionGroups)
      .set({ name: parsed.data })
      .where(eq(optionGroups.id, groupId))
      .returning({ productId: optionGroups.productId }),
  );
  if (rows.length === 0) return fail("Grupo não encontrado.");
  refresh(rows[0]?.productId);
  return { ok: true };
}

export async function deleteGroup(groupId: string): Promise<ActionResult> {
  const { store } = await requireSeller();
  const rows = await withStore(store.id, (tx) =>
    tx
      .delete(optionGroups)
      .where(eq(optionGroups.id, groupId))
      .returning({ productId: optionGroups.productId }),
  );
  if (rows.length === 0) return fail("Grupo não encontrado.");
  refresh(rows[0]?.productId);
  return { ok: true };
}

export async function moveGroup(
  groupId: string,
  direction: -1 | 1,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const productId = await withStore(store.id, async (tx) => {
    const group = await ownGroup(tx, groupId);
    if (!group) return null;
    const rows = await tx
      .select({ id: optionGroups.id })
      .from(optionGroups)
      .where(eq(optionGroups.productId, group.productId))
      .orderBy(asc(optionGroups.position), asc(optionGroups.createdAt));
    await swapPositions(tx, optionGroups, rows, groupId, direction);
    return group.productId;
  });
  if (productId) refresh(productId);
  return { ok: true };
}

export async function setDefaultOption(
  groupId: string,
  optionId: string | null,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const result = await withStore(store.id, async (tx) => {
    const group = await ownGroup(tx, groupId);
    if (!group) return fail("Grupo não encontrado.");
    if (optionId) {
      const [opt] = await tx
        .select({ id: options.id })
        .from(options)
        .where(and(eq(options.id, optionId), eq(options.groupId, groupId)));
      if (!opt) return fail("Opção não encontrada.");
    }
    await tx
      .update(optionGroups)
      .set({ defaultOptionId: optionId })
      .where(eq(optionGroups.id, groupId));
    return { ok: true as const, productId: group.productId };
  });
  if (result.ok) refresh(result.productId);
  return result.ok ? { ok: true } : result;
}

// ── Opções ─────────────────────────────────────────────────────────────────────

export async function addOption(
  groupId: string,
  input: OptionInput,
): Promise<ActionResult<{ optionId: string }>> {
  const { store } = await requireSeller();
  const parsed = optionInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const result = await withStore(store.id, async (tx) => {
    const group = await ownGroup(tx, groupId);
    if (!group) return fail("Grupo não encontrado.");
    const created = await insertOption(
      tx,
      store.id,
      group,
      parsed.data,
      await nextPosition(tx, options, eq(options.groupId, groupId)),
    );
    if (!created.ok) return created;
    if (!group.defaultOptionId)
      await tx
        .update(optionGroups)
        .set({ defaultOptionId: created.optionId })
        .where(eq(optionGroups.id, groupId));
    return { ...created, productId: group.productId };
  });
  if (result.ok) refresh(result.productId);
  return result.ok ? { ok: true, optionId: result.optionId } : result;
}

export async function updateOption(
  optionId: string,
  input: OptionInput,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const parsed = optionInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const result = await withStore(store.id, async (tx) => {
    const [opt] = await tx
      .select({ groupId: options.groupId })
      .from(options)
      .where(eq(options.id, optionId));
    const group = opt ? await ownGroup(tx, opt.groupId) : null;
    if (!group) return fail("Opção não encontrada.");
    if (hasColor(group.kind) && !parsed.data.colorHex)
      return fail("Escolha a cor.");
    if (group.kind === "envelope" && !(await ownTheme(tx, parsed.data.themeId)))
      return fail("Tema não encontrado.");
    let backCover: BackCover | null = null;
    if (group.kind === "back_cover") {
      const resolved = await resolveBackCover(
        tx,
        parsed.data.backCover ?? { kind: "same_as_front" },
      );
      if (!resolved.ok) return resolved;
      backCover = resolved.value;
    }
    await tx
      .update(options)
      .set({
        name: parsed.data.name,
        colorHex: hasColor(group.kind) ? (parsed.data.colorHex ?? null) : null,
        // Arame: mantém o desenho 3D atual quando a tela não manda outro.
        ...(group.kind === "wire" && parsed.data.wire !== undefined
          ? { wire: parsed.data.wire }
          : {}),
        backCover,
        ...(group.kind === "interior" &&
        parsed.data.interiorLayout !== undefined
          ? { interiorLayout: parsed.data.interiorLayout }
          : {}),
        ...(group.kind === "envelope" && parsed.data.themeId !== undefined
          ? { themeId: parsed.data.themeId }
          : {}),
      })
      .where(eq(options.id, optionId));
    return { ok: true as const, productId: group.productId };
  });
  if (result.ok) refresh(result.productId);
  return result.ok ? { ok: true } : result;
}

export async function deleteOption(optionId: string): Promise<ActionResult> {
  const { store } = await requireSeller();
  const productId = await withStore(store.id, async (tx) => {
    const [opt] = await tx
      .delete(options)
      .where(eq(options.id, optionId))
      .returning({ groupId: options.groupId });
    if (!opt) return null;
    const group = await ownGroup(tx, opt.groupId);
    if (group?.defaultOptionId === optionId) {
      const [first] = await tx
        .select({ id: options.id })
        .from(options)
        .where(eq(options.groupId, opt.groupId))
        .orderBy(asc(options.position))
        .limit(1);
      await tx
        .update(optionGroups)
        .set({ defaultOptionId: first?.id ?? null })
        .where(eq(optionGroups.id, opt.groupId));
    }
    return group?.productId ?? null;
  });
  if (!productId) return fail("Opção não encontrada.");
  refresh(productId);
  return { ok: true };
}

export async function moveOption(
  optionId: string,
  direction: -1 | 1,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const productId = await withStore(store.id, async (tx) => {
    const [opt] = await tx
      .select({ groupId: options.groupId })
      .from(options)
      .where(eq(options.id, optionId));
    if (!opt) return null;
    const rows = await tx
      .select({ id: options.id })
      .from(options)
      .where(eq(options.groupId, opt.groupId))
      .orderBy(asc(options.position), asc(options.createdAt));
    await swapPositions(tx, options, rows, optionId, direction);
    return (await ownGroup(tx, opt.groupId))?.productId ?? null;
  });
  if (productId) refresh(productId);
  return { ok: true };
}

export async function setOptionImage(
  optionId: string,
  kind: "optionPhoto" | "optionSpread" | "optionPattern",
  key: string | null,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (key && !isStoreImageKey(store.id, key, kind, optionId))
    return fail("Imagem inválida.");
  const productId = await withStore(store.id, async (tx) => {
    const [opt] = await tx
      .update(options)
      .set(
        kind === "optionPhoto"
          ? { photoKey: key }
          : kind === "optionSpread"
            ? { spreadImageKey: key }
            : { patternImageKey: key },
      )
      .where(eq(options.id, optionId))
      .returning({ groupId: options.groupId });
    if (!opt) return null;
    return (await ownGroup(tx, opt.groupId))?.productId ?? null;
  });
  if (!productId) return fail("Opção não encontrada.");
  refresh(productId);
  return { ok: true };
}

// ── Ordem ──────────────────────────────────────────────────────────────────────

/** Troca de lugar com o vizinho e regrava posições 0..n-1 (corrige buracos). */
async function swapPositions(
  tx: Tx,
  table:
    | typeof products
    | typeof productSizes
    | typeof optionGroups
    | typeof options,
  rows: { id: string }[],
  id: string,
  direction: -1 | 1,
): Promise<void> {
  const ids = rows.map((r) => r.id);
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return;
  const a = ids[index];
  const b = ids[target];
  if (!a || !b) return;
  ids[index] = b;
  ids[target] = a;
  for (const [position, rowId] of ids.entries()) {
    await tx.update(table).set({ position }).where(eq(table.id, rowId));
  }
}

// ── Materiais em produtos que já existem (§6.4.1) ─────────────────────────────

/** Grupos do produto como o planejador precisa (nome e desenho do arame de cada opção). */
async function productSnapshot(
  tx: Tx,
  productId: string,
): Promise<ProductGroupSnapshot[]> {
  const groups = await tx
    .select({ id: optionGroups.id, kind: optionGroups.kind })
    .from(optionGroups)
    .where(eq(optionGroups.productId, productId));
  if (groups.length === 0) return [];
  const opts = await tx
    .select({
      groupId: options.groupId,
      name: options.name,
      wire: options.wire,
    })
    .from(options)
    .where(
      inArray(
        options.groupId,
        groups.map((g) => g.id),
      ),
    );
  return groups.map((g) => ({
    id: g.id,
    kind: g.kind,
    options: opts
      .filter((o) => o.groupId === g.id)
      .map((o) => ({ name: o.name, wire: o.wire })),
  }));
}

type MaterialApply =
  | { status: "added" | "present" }
  | { status: "blocked"; reason: string };

/** Põe o material no produto: grupo novo com tudo, ou só as opções que faltam no grupo que já existe. */
async function applyMaterial(
  tx: Tx,
  storeId: string,
  productId: string,
  material: Material,
): Promise<MaterialApply> {
  const groups = await productSnapshot(tx, productId);
  const plan = planMaterialForProduct(material, groups);
  if (plan.kind === "present") return { status: "present" };
  if (plan.kind === "blocked")
    return { status: "blocked", reason: plan.reason };
  if (plan.kind === "new") {
    if (groups.length >= 10)
      return { status: "blocked", reason: "O produto já tem 10 grupos." };
    const created = await insertGroups(tx, storeId, productId, [plan.group]);
    if (!created.ok) throw new Error(created.error);
    return { status: "added" };
  }
  const group = { id: plan.groupId, kind: material.kind as GroupInput["kind"] };
  let position = await nextPosition(
    tx,
    options,
    eq(options.groupId, plan.groupId),
  );
  for (const option of plan.options) {
    const created = await insertOption(tx, storeId, group, option, position++);
    if (!created.ok) throw new Error(created.error);
  }
  return { status: "added" };
}

const idsSchema = z.array(z.uuid()).min(1).max(100);

/** Página do produto: "Adicionar material" (entra com todas as cores; ela tira o que não quiser). */
export async function addMaterialsToProduct(
  productId: string,
  materialIds: string[],
): Promise<ActionResult<{ added: number; skipped: string[] }>> {
  const { store } = await requireSeller();
  const ids = idsSchema.safeParse(materialIds);
  if (!ids.success) return fail("Escolha pelo menos um material.");
  const result = await withStore(store.id, async (tx) => {
    if (!(await ownProduct(tx, productId)))
      return fail("Produto não encontrado.");
    const all = await selectMaterials(tx);
    let added = 0;
    const skipped: string[] = [];
    for (const id of new Set(ids.data)) {
      const material = all.find((m) => m.id === id);
      if (!material || !isOptionMaterial(material)) {
        skipped.push("Material não encontrado.");
        continue;
      }
      const r = await applyMaterial(tx, store.id, productId, material);
      if (r.status === "added") added++;
      if (r.status === "blocked") skipped.push(`${material.name}: ${r.reason}`);
    }
    return { ok: true as const, added, skipped };
  });
  if (result.ok) {
    await markOnboarding(store.id, { optionsDone: true });
    refresh(productId);
  }
  return result;
}

/** Material novo: "Em quais produtos?" (padrão: todos). */
export async function addMaterialToProducts(
  materialId: string,
  productIds: string[],
): Promise<
  ActionResult<{
    added: number;
    skipped: { product: string; reason: string }[];
  }>
> {
  const { store } = await requireSeller();
  const id = z.uuid().safeParse(materialId);
  const ids = idsSchema.safeParse(productIds);
  if (!id.success) return fail("Material não encontrado.");
  if (!ids.success) return fail("Escolha pelo menos um produto.");
  const result = await withStore(store.id, async (tx) => {
    const material = (await selectMaterials(tx)).find((m) => m.id === id.data);
    if (!material || !isOptionMaterial(material))
      return fail("Material não encontrado.");
    const rows = await tx
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(inArray(products.id, [...new Set(ids.data)]));
    let added = 0;
    const skipped: { product: string; reason: string }[] = [];
    for (const product of rows) {
      const r = await applyMaterial(tx, store.id, product.id, material);
      if (r.status === "added") added++;
      if (r.status === "blocked")
        skipped.push({ product: product.name, reason: r.reason });
    }
    return { ok: true as const, added, skipped };
  });
  if (result.ok) refresh();
  return result;
}
