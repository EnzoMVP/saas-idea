// Validação de um item contra o catálogo DO BANCO (nunca confia em preço, gabarito ou dimensões
// vindas do navegador) e montagem do retrato ("snapshot") gravado no pedido.

import { schema, type Tx } from "@capaki/db";
import type { ChosenOption } from "@capaki/db/schema";
import {
  checkReadyTexts,
  fixedOptionId,
  isOptionalGroupKind,
  lockedTextIds,
  MAX_ITEM_QUANTITY,
  modelOptions,
  NO_OPTION,
  noOptionLabel,
  normalizeDesignRules,
} from "@capaki/domain";
import {
  adaptTextBoxes,
  type BackCover,
  type Background,
  type BackgroundAdjust,
  type CoverDesign,
  clampBackgroundAdjust,
  coverFitRect,
  effectiveDpi,
  LOW_DPI_THRESHOLD,
  MAX_TEXT_BOXES,
  type PrintSpec,
  pieceGeometry,
  type Size,
  type TextBox,
} from "@capaki/print-engine";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { type FontRef, loadStoreFonts } from "./fonts";

const {
  products,
  productSizes,
  optionGroups,
  options,
  coverArts,
  customerUploads,
  designs,
} = schema;

const hex = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "cor inválida");
const mm = z.number().finite();
const pixelSize = z
  .object({ width: z.number().positive(), height: z.number().positive() })
  .optional();
const adjust = z
  .object({ zoom: z.number().finite(), offsetX: mm, offsetY: mm })
  .optional();

export const textBoxSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().max(80),
  fontId: z.string().min(1).max(120),
  colorHex: hex,
  /** Degradê de `colorHex` até `toHex`; ausente = cor sólida. */
  gradient: z
    .object({
      toHex: hex,
      direction: z.enum(["horizontal", "vertical", "diagonal"]),
    })
    .optional(),
  fontSize: z.number().positive().max(200),
  x: mm,
  y: mm,
  width: z.number().positive().max(1000),
  align: z.enum(["left", "center", "right"]),
  /** Layout de modelo pronto: texto fixo da vendedora (não vai para o pedido). */
  locked: z.boolean().optional(),
  plate: z
    .object({
      enabled: z.boolean(),
      colorHex: hex,
      opacity: z.number().min(0).max(1),
      radius: z.number().min(0).max(100),
      padding: z.number().min(0).max(50),
    })
    .optional(),
});

export const coverDesignSchema = z.object({
  background: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("art"), artId: z.uuid(), pixelSize, adjust }),
    z.object({
      kind: z.literal("upload"),
      uploadId: z.uuid(),
      pixelSize,
      adjust,
    }),
    z.object({ kind: z.literal("solid"), colorHex: hex }),
  ]),
  textBoxes: z.array(textBoxSchema).max(MAX_TEXT_BOXES),
  backCover: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("same_as_front") }),
    z.object({ kind: z.literal("art"), artId: z.uuid(), pixelSize, adjust }),
    z.object({ kind: z.literal("solid"), colorHex: hex }),
  ]),
});

export type DesignInput = z.infer<typeof coverDesignSchema>;

export const cartItemSchema = z.object({
  localId: z.string().max(100).optional(),
  productId: z.uuid(),
  productSizeId: z.uuid(),
  mode: z.enum(["ready_design", "diy"]),
  designId: z.uuid().optional(),
  design: coverDesignSchema,
  optionIds: z.record(z.string(), z.string()),
  quantity: z.number().int().min(1).max(MAX_ITEM_QUANTITY),
});

export type CartItemInput = z.infer<typeof cartItemSchema>;

type ProductRow = typeof products.$inferSelect;
type SizeRow = typeof productSizes.$inferSelect;
type GroupRow = typeof optionGroups.$inferSelect;
type OptionRow = typeof options.$inferSelect;
type ArtRow = typeof coverArts.$inferSelect;
type UploadRow = typeof customerUploads.$inferSelect;
type DesignRow = typeof designs.$inferSelect;

export interface Catalog {
  products: Map<string, ProductRow>;
  sizes: Map<string, SizeRow>;
  groupsByProduct: Map<string, GroupRow[]>;
  optionsByGroup: Map<string, OptionRow[]>;
  arts: Map<string, ArtRow>;
  uploads: Map<string, UploadRow>;
  designs: Map<string, DesignRow>;
  /** Tamanho em que o layout de texto do produto foi desenhado (o padrão; senão o primeiro ativo). */
  layoutSpecs: Map<string, PrintSpec>;
  fonts: Map<string, FontRef>;
}

function uniq(values: Iterable<string | undefined>): string[] {
  return [...new Set([...values].filter((v): v is string => !!v))];
}

function designRefs(d: DesignInput): { arts: string[]; uploads: string[] } {
  const arts: string[] = [];
  const uploads: string[] = [];
  if (d.background.kind === "art") arts.push(d.background.artId);
  if (d.background.kind === "upload") uploads.push(d.background.uploadId);
  if (d.backCover.kind === "art") arts.push(d.backCover.artId);
  return { arts, uploads };
}

/** Carrega de uma vez tudo que os itens referenciam (dentro do contexto da loja). */
export async function loadCatalog(
  tx: Tx,
  storeId: string,
  items: readonly Pick<
    CartItemInput,
    "productId" | "productSizeId" | "designId" | "design"
  >[],
): Promise<Catalog> {
  const productIds = uniq(items.map((i) => i.productId));
  const sizeIds = uniq(items.map((i) => i.productSizeId));
  const designIds = uniq(items.map((i) => i.designId));
  const uploadIds = uniq(items.flatMap((i) => designRefs(i.design).uploads));

  const productRows = productIds.length
    ? await tx
        .select()
        .from(products)
        .where(
          and(eq(products.storeId, storeId), inArray(products.id, productIds)),
        )
    : [];
  const sizeRows = sizeIds.length
    ? await tx
        .select()
        .from(productSizes)
        .where(
          and(
            eq(productSizes.storeId, storeId),
            inArray(productSizes.id, sizeIds),
          ),
        )
    : [];
  const layoutSizeRows = productIds.length
    ? await tx
        .select({
          productId: productSizes.productId,
          printSpec: productSizes.printSpec,
          isDefault: productSizes.isDefault,
        })
        .from(productSizes)
        .where(
          and(
            eq(productSizes.storeId, storeId),
            inArray(productSizes.productId, productIds),
            eq(productSizes.active, true),
          ),
        )
        .orderBy(asc(productSizes.position), asc(productSizes.createdAt))
    : [];
  const layoutSpecs = new Map<string, PrintSpec>();
  // Mesmo critério da loja e do painel: o tamanho marcado como padrão; senão o primeiro ativo.
  for (const r of layoutSizeRows)
    if (!layoutSpecs.has(r.productId))
      layoutSpecs.set(r.productId, r.printSpec);
  const withDefault = new Set<string>();
  for (const r of layoutSizeRows)
    if (r.isDefault && !withDefault.has(r.productId)) {
      withDefault.add(r.productId);
      layoutSpecs.set(r.productId, r.printSpec);
    }
  const groupRows = productIds.length
    ? await tx
        .select()
        .from(optionGroups)
        .where(
          and(
            eq(optionGroups.storeId, storeId),
            inArray(optionGroups.productId, productIds),
          ),
        )
        .orderBy(optionGroups.position)
    : [];
  const groupIds = groupRows.map((g) => g.id);
  const optionRows = groupIds.length
    ? await tx
        .select()
        .from(options)
        .where(
          and(eq(options.storeId, storeId), inArray(options.groupId, groupIds)),
        )
        .orderBy(options.position)
    : [];
  const designRows = designIds.length
    ? await tx
        .select()
        .from(designs)
        .where(
          and(eq(designs.storeId, storeId), inArray(designs.id, designIds)),
        )
    : [];
  // Artes: as do design + as dos modelos prontos + as contracapas das opções.
  const artIds = uniq([
    ...items.flatMap((i) => designRefs(i.design).arts),
    ...designRows.map((d) => d.coverArtId),
    ...optionRows.map((o) =>
      o.backCover?.kind === "art" ? o.backCover.artId : undefined,
    ),
  ]);
  const artRows = artIds.length
    ? await tx
        .select()
        .from(coverArts)
        .where(
          and(eq(coverArts.storeId, storeId), inArray(coverArts.id, artIds)),
        )
    : [];
  const uploadRows = uploadIds.length
    ? await tx
        .select()
        .from(customerUploads)
        .where(
          and(
            eq(customerUploads.storeId, storeId),
            inArray(customerUploads.id, uploadIds),
          ),
        )
    : [];

  const groupsByProduct = new Map<string, GroupRow[]>();
  for (const g of groupRows)
    groupsByProduct.set(g.productId, [
      ...(groupsByProduct.get(g.productId) ?? []),
      g,
    ]);
  const optionsByGroup = new Map<string, OptionRow[]>();
  for (const o of optionRows)
    optionsByGroup.set(o.groupId, [
      ...(optionsByGroup.get(o.groupId) ?? []),
      o,
    ]);

  return {
    products: new Map(productRows.map((r) => [r.id, r])),
    sizes: new Map(sizeRows.map((r) => [r.id, r])),
    groupsByProduct,
    optionsByGroup,
    arts: new Map(artRows.map((r) => [r.id, r])),
    uploads: new Map(uploadRows.map((r) => [r.id, r])),
    designs: new Map(designRows.map((r) => [r.id, r])),
    layoutSpecs,
    fonts: await loadStoreFonts(tx, storeId),
  };
}

export interface ResolvedItem {
  productId: string;
  productSizeId: string;
  designId: string | null;
  mode: "ready_design" | "diy";
  productName: string;
  sizeLabel: string;
  printSpec: PrintSpec;
  unitPriceCents: number;
  quantity: number;
  design: CoverDesign;
  options: ChosenOption[];
  effectiveDpi: number | null;
  lowRes: boolean;
  uploadIds: string[];
}

export class ItemError extends Error {
  constructor(
    readonly code: "item_unavailable" | "invalid_input",
    message: string,
  ) {
    super(message);
  }
}

const unavailable = (msg: string) => new ItemError("item_unavailable", msg);
const invalid = (msg: string) => new ItemError("invalid_input", msg);

function artPixelSize(art: ArtRow): Size {
  if (art.status !== "ready" || !art.pixelWidth || !art.pixelHeight)
    throw unavailable("Uma das capas escolhidas não está mais disponível.");
  return { width: art.pixelWidth, height: art.pixelHeight };
}

function fitAdjust(
  size: Size,
  spec: PrintSpec,
  adj: BackgroundAdjust | undefined,
): BackgroundAdjust | undefined {
  return adj
    ? clampBackgroundAdjust(size, pieceGeometry(spec, "front").printBox, adj)
    : undefined;
}

function dpiOf(size: Size, spec: PrintSpec, adj?: BackgroundAdjust): number {
  const box = pieceGeometry(spec, "front").printBox;
  return effectiveDpi(size, coverFitRect(size, box, adj));
}

export interface ResolveOptions {
  /** Uploads já ligados a este pedido também valem (edição pela vendedora). */
  orderId?: string;
  /**
   * Correção pela vendedora (§5.3): mantém o gabarito do pedido e aceita produto/tamanho/opção
   * desativados depois do envio (o pedido continua valendo).
   */
  editing?: { printSpec: PrintSpec };
}

/** Valida um item do carrinho e devolve o retrato a gravar. Lança ItemError. */
export function resolveItem(
  catalog: Catalog,
  item: CartItemInput,
  opts: ResolveOptions = {},
): ResolvedItem {
  const lenient = opts.editing !== undefined;
  const product = catalog.products.get(item.productId);
  if (!product || (!product.active && !lenient))
    throw unavailable("Um dos produtos não está mais disponível.");
  const size = catalog.sizes.get(item.productSizeId);
  if (!size || (!size.active && !lenient) || size.productId !== product.id)
    throw unavailable(
      `O tamanho escolhido de "${product.name}" não está mais disponível.`,
    );
  const spec = opts.editing?.printSpec ?? size.printSpec;

  // Modelo pronto: tem que existir, estar ativo e ser deste produto; a capa é a do modelo (enviar a
  // própria imagem é o "faça você mesmo"). O que a cliente pode mudar vem das regras do PRODUTO, que
  // todos os modelos herdam (§4.2, §6.6). A correção pela vendedora (lenient) não segue essas regras.
  let designRow: DesignRow | null = null;
  if (item.mode === "ready_design") {
    const d = item.designId ? catalog.designs.get(item.designId) : undefined;
    if (!d || (!d.active && !lenient) || d.productId !== product.id)
      throw unavailable("Um dos modelos escolhidos não está mais disponível.");
    if (
      item.design.background.kind !== "art" ||
      item.design.background.artId !== d.coverArtId
    )
      throw invalid("A capa do modelo pronto não confere.");
    designRow = d;
  }
  const designId = designRow?.id ?? null;
  const rules =
    designRow && !lenient ? normalizeDesignRules(product.designRules) : null;

  // Opções: cada grupo do produto com a escolha (ou o padrão da vendedora). Envelope, marca-página e
  // elástico aceitam "sem" (NO_OPTION): fica gravado como "Sem elástico", sem cor (§4.2, §6.4).
  const groups = catalog.groupsByProduct.get(product.id) ?? [];
  for (const groupId of Object.keys(item.optionIds)) {
    if (!groups.some((g) => g.id === groupId))
      throw unavailable(
        `Uma opção de "${product.name}" não está mais disponível.`,
      );
  }
  const chosen: ChosenOption[] = [];
  let backOption: OptionRow | undefined;
  for (const group of groups) {
    const all = (catalog.optionsByGroup.get(group.id) ?? []).filter(
      (o) => o.active || lenient,
    );
    // Modelo pronto: só as opções que a vendedora deixou marcadas no modelo (§6.6).
    const active =
      designRow && !lenient
        ? modelOptions(all, designRow.hiddenOptionIds)
        : all;
    if (active.length === 0) continue;
    // Grupo fixo no modelo pronto: a escolha da vendedora para o modelo (ou o padrão do produto),
    // seja qual for o pedido.
    const wanted = rules?.fixedGroupIds.includes(group.id)
      ? fixedOptionId(
          { defaultOptionId: group.defaultOptionId, options: active },
          designRow?.optionDefaults[group.id],
        )
      : item.optionIds[group.id];
    if (wanted === NO_OPTION) {
      if (!isOptionalGroupKind(group.kind))
        throw invalid(`Escolha uma opção em "${group.name}".`);
      chosen.push({
        groupId: group.id,
        groupName: group.name,
        groupKind: group.kind,
        optionId: NO_OPTION,
        optionName: noOptionLabel(group.kind),
        colorHex: null,
      });
      continue;
    }
    const option = wanted
      ? active.find((o) => o.id === wanted)
      : (active.find((o) => o.id === group.defaultOptionId) ?? active[0]);
    if (!option)
      throw unavailable(
        `A opção escolhida em "${group.name}" não está mais disponível.`,
      );
    if (group.kind === "back_cover") backOption = option;
    chosen.push({
      groupId: group.id,
      groupName: group.name,
      groupKind: group.kind,
      optionId: option.id,
      optionName: option.name,
      colorHex: option.colorHex,
    });
  }

  // Fundo (dimensões sempre do banco).
  const uploadIds: string[] = [];
  const bg = item.design.background;
  let background: Background;
  let frontDpi: number | null = null;
  if (bg.kind === "art") {
    const art = catalog.arts.get(bg.artId);
    if (
      art?.usage !== "cover" ||
      (art.productIds && !art.productIds.includes(product.id))
    )
      throw unavailable("Uma das capas escolhidas não está mais disponível.");
    const px = artPixelSize(art);
    // Enquadramento travado pelo produto: vale o da vendedora para este tamanho.
    const wantedAdj =
      rules && designRow && !rules.coverAdjust
        ? designRow.adjustBySize[size.id]
        : bg.adjust;
    const adj = fitAdjust(px, spec, wantedAdj);
    background = {
      kind: "art",
      artId: art.id,
      pixelSize: px,
      ...(adj ? { adjust: adj } : {}),
    };
    frontDpi = dpiOf(px, spec, adj);
  } else if (bg.kind === "upload") {
    const up = catalog.uploads.get(bg.uploadId);
    const usable =
      up &&
      up.status === "ready" &&
      up.rightsConfirmed &&
      up.pixelWidth &&
      up.pixelHeight &&
      (up.orderId === null || up.orderId === opts.orderId);
    if (!usable || !up.pixelWidth || !up.pixelHeight)
      throw unavailable(
        "A imagem enviada não está disponível. Envie a imagem de novo.",
      );
    const px = { width: up.pixelWidth, height: up.pixelHeight };
    const adj = fitAdjust(px, spec, bg.adjust);
    background = {
      kind: "upload",
      uploadId: up.id,
      pixelSize: px,
      ...(adj ? { adjust: adj } : {}),
    };
    frontDpi = dpiOf(px, spec, adj);
    uploadIds.push(up.id);
  } else {
    background = { kind: "solid", colorHex: bg.colorHex };
  }

  // Contracapa: definida pela opção do grupo "contracapa" quando o produto tem esse grupo.
  const clientBack = item.design.backCover;
  const backSource: BackCover | DesignInput["backCover"] =
    backOption?.backCover ?? clientBack;
  let backCover: BackCover;
  let backDpi: number | null = null;
  if (backSource.kind === "art") {
    const art = catalog.arts.get(backSource.artId);
    if (!art)
      throw unavailable("A contracapa escolhida não está mais disponível.");
    const px = artPixelSize(art);
    const wantedAdj =
      clientBack.kind === "art" && clientBack.artId === art.id
        ? clientBack.adjust
        : undefined;
    const adj = fitAdjust(px, spec, wantedAdj);
    backCover = {
      kind: "art",
      artId: art.id,
      pixelSize: px,
      ...(adj ? { adjust: adj } : {}),
    };
    backDpi = dpiOf(px, spec, adj);
  } else if (backSource.kind === "solid") {
    backCover = { kind: "solid", colorHex: backSource.colorHex };
  } else {
    backCover = { kind: "same_as_front" };
  }

  // Textos: até 5, fontes da loja/plataforma.
  const textBoxes: TextBox[] = item.design.textBoxes.map((t) => {
    if (!catalog.fonts.has(t.fontId))
      throw invalid("Uma das fontes escolhidas não está disponível.");
    return {
      id: t.id,
      text: t.text,
      fontId: t.fontId,
      colorHex: t.colorHex,
      ...(t.gradient ? { gradient: { ...t.gradient } } : {}),
      fontSize: t.fontSize,
      x: t.x,
      y: t.y,
      width: t.width,
      align: t.align,
      ...(t.plate ? { plate: { ...t.plate } } : {}),
    };
  });
  const ids = new Set(textBoxes.map((t) => t.id));
  if (ids.size !== textBoxes.length)
    throw invalid("Caixas de texto repetidas.");
  if (rules && designRow) {
    const productLayout = product.defaultTextLayout;
    const layout = designRow.textLayout ?? productLayout;
    const expected = adaptTextBoxes(
      layout,
      catalog.layoutSpecs.get(product.id) ?? spec,
      spec,
    );
    const problem = checkReadyTexts(
      rules,
      expected,
      textBoxes,
      lockedTextIds(layout, productLayout),
    );
    if (problem) throw invalid(problem);
  }

  const dpis = [frontDpi, backDpi].filter((d): d is number => d !== null);
  const minDpi = dpis.length ? Math.min(...dpis) : null;
  return {
    productId: product.id,
    productSizeId: size.id,
    designId,
    mode: item.mode,
    productName: product.name,
    sizeLabel: size.label,
    printSpec: spec,
    unitPriceCents: size.priceCents,
    quantity: item.quantity,
    design: { background, textBoxes, backCover },
    options: chosen,
    effectiveDpi: minDpi === null ? null : Math.floor(minDpi),
    lowRes: minDpi !== null && minDpi < LOW_DPI_THRESHOLD,
    uploadIds,
  };
}

/** Liga as imagens da cliente ao pedido. Falso se alguma já foi usada em outro pedido. */
export async function linkUploadsToOrder(
  tx: Tx,
  storeId: string,
  orderId: string,
  uploadIds: readonly string[],
): Promise<boolean> {
  if (uploadIds.length === 0) return true;
  const ids = uniq(uploadIds);
  const linked = await tx
    .update(customerUploads)
    .set({ orderId })
    .where(
      and(
        eq(customerUploads.storeId, storeId),
        inArray(customerUploads.id, ids),
        // Só uploads livres (ou já deste pedido): o mesmo arquivo não vai para dois pedidos.
        eq(customerUploads.status, "ready"),
        or(
          isNull(customerUploads.orderId),
          eq(customerUploads.orderId, orderId),
        ),
      ),
    )
    .returning({ id: customerUploads.id, orderId: customerUploads.orderId });
  return linked.length === ids.length;
}
