// Leitura da biblioteca de capas para o painel (sempre via withStore / RLS).
import "server-only";
import { schema, withStore } from "@capaki/db";
import { artDpiBySize, type DpiSize, type SizeDpi } from "@capaki/db/art-dpi";
import { listDpiSizes } from "@capaki/db/catalog";
import {
  type DesignRules,
  modelOptions,
  normalizeDesignRules,
} from "@capaki/domain";
import type {
  BackgroundAdjust,
  PrintSpec,
  TextBox,
} from "@capaki/print-engine";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { ImageRef } from "@/components/editor/contract";
import type { ProductKind } from "@/components/editor/product-words";
import { mediaUrl } from "@/lib/media";
import {
  loadGroups,
  resolveImages,
  toGroupViews,
} from "@/lib/storefront/catalog";
import type { OptionGroupView } from "@/lib/storefront/types";

const {
  coverArts,
  coverArtThemes,
  designs,
  importBatches,
  optionGroups,
  products,
  productSizes,
  themes,
} = schema;

export type ArtStatus = "uploading" | "processing" | "ready" | "failed";

export interface LibraryArt {
  id: string;
  fileName: string;
  usage: "cover" | "back";
  status: ArtStatus;
  error: string | null;
  thumbUrl: string | null;
  webUrl: string | null;
  pixelWidth: number | null;
  pixelHeight: number | null;
  /** null = todos os produtos. */
  productIds: string[] | null;
  themeIds: string[];
  /** Tamanhos (ids) onde fica abaixo de 200 DPI no enquadramento automático. */
  lowDpiSizeIds: string[];
  /** Avisos do arquivo enviado (JPG muito comprimido, GIF, CMYK...). */
  qualityNotes: string[];
  createdAt: string;
}

export interface LibraryTheme {
  id: string;
  name: string;
  position: number;
  count: number;
}

export interface LibraryProduct {
  id: string;
  name: string;
  active: boolean;
  sizes: { id: string; label: string; printSpec: PrintSpec }[];
}

export interface ImportSummary {
  id: string;
  status: "uploading" | "processing" | "done" | "failed";
  source: "browser" | "server_zip";
  total: number;
  processed: number;
  failed: number;
  createdAt: string;
}

export interface LibraryData {
  arts: LibraryArt[];
  themes: LibraryTheme[];
  products: LibraryProduct[];
  sizes: DpiSize[];
  counts: { cover: number; back: number };
  imports: ImportSummary[];
}

const iso = (d: Date) => d.toISOString();

export async function getLibrary(storeId: string): Promise<LibraryData> {
  return withStore(storeId, async (tx) => {
    const [artRows, themeRows, links, productRows, sizeRows, sizes, batchRows] =
      await Promise.all([
        tx.select().from(coverArts).orderBy(desc(coverArts.createdAt)),
        tx
          .select()
          .from(themes)
          .orderBy(asc(themes.position), asc(themes.name)),
        tx.select().from(coverArtThemes),
        tx.select().from(products).orderBy(asc(products.position)),
        tx
          .select()
          .from(productSizes)
          .where(eq(productSizes.active, true))
          .orderBy(asc(productSizes.position)),
        listDpiSizes(tx, storeId),
        tx
          .select()
          .from(importBatches)
          .orderBy(desc(importBatches.createdAt))
          .limit(5),
      ]);

    const themesByArt = new Map<string, string[]>();
    const countByTheme = new Map<string, number>();
    for (const l of links) {
      themesByArt.set(l.coverArtId, [
        ...(themesByArt.get(l.coverArtId) ?? []),
        l.themeId,
      ]);
      countByTheme.set(l.themeId, (countByTheme.get(l.themeId) ?? 0) + 1);
    }

    const arts: LibraryArt[] = artRows.map((a) => {
      const pixel =
        a.pixelWidth && a.pixelHeight
          ? { width: a.pixelWidth, height: a.pixelHeight }
          : null;
      return {
        id: a.id,
        fileName: a.fileName,
        usage: a.usage,
        status: a.status,
        error: a.error,
        thumbUrl: mediaUrl(a.thumbKey),
        webUrl: mediaUrl(a.webKey),
        pixelWidth: a.pixelWidth,
        pixelHeight: a.pixelHeight,
        productIds: a.productIds,
        themeIds: themesByArt.get(a.id) ?? [],
        lowDpiSizeIds: pixel
          ? artDpiBySize(pixel, sizes, a.usage === "back" ? null : a.productIds)
              .filter((d) => d.low)
              .map((d) => d.sizeId)
          : [],
        qualityNotes: a.qualityNotes ?? [],
        createdAt: iso(a.createdAt),
      };
    });

    return {
      arts,
      themes: themeRows.map((t) => ({
        id: t.id,
        name: t.name,
        position: t.position,
        count: countByTheme.get(t.id) ?? 0,
      })),
      products: productRows.map((p) => ({
        id: p.id,
        name: p.name,
        active: p.active,
        sizes: sizeRows
          .filter((s) => s.productId === p.id)
          .map((s) => ({ id: s.id, label: s.label, printSpec: s.printSpec })),
      })),
      sizes,
      counts: {
        cover: arts.filter((a) => a.usage === "cover").length,
        back: arts.filter((a) => a.usage === "back").length,
      },
      imports: batchRows.map((b) => ({
        id: b.id,
        status: b.status,
        source: b.source,
        total: b.total,
        processed: b.processed,
        failed: b.failed,
        createdAt: iso(b.createdAt),
      })),
    };
  });
}

// ── Detalhe de uma capa ─────────────────────────────────────────────────────

export interface ArtDesign {
  designId: string;
  productId: string;
  productName: string;
  active: boolean;
  adjustBySize: Record<string, BackgroundAdjust>;
  /** O modelo tem layout de texto próprio (senão usa o padrão do produto). */
  customLayout: boolean;
  sizes: (SizeDpi & { printSpec: PrintSpec })[];
}

export interface ArtDetail {
  art: LibraryArt;
  designs: ArtDesign[];
  /** DPI por tamanho (sem ajuste), inclusive produtos onde a capa não está. */
  dpi: SizeDpi[];
}

export async function getArtDetail(
  storeId: string,
  artId: string,
): Promise<ArtDetail | null> {
  const lib = await getLibrary(storeId);
  const art = lib.arts.find((a) => a.id === artId);
  if (!art) return null;
  const rows = await withStore(storeId, (tx) =>
    tx
      .select({
        id: designs.id,
        productId: designs.productId,
        active: designs.active,
        adjustBySize: designs.adjustBySize,
        textLayout: designs.textLayout,
      })
      .from(designs)
      .where(eq(designs.coverArtId, artId)),
  );
  const pixel =
    art.pixelWidth && art.pixelHeight
      ? { width: art.pixelWidth, height: art.pixelHeight }
      : null;
  const specBySize = new Map(lib.sizes.map((s) => [s.sizeId, s.printSpec]));
  return {
    art,
    dpi: pixel ? artDpiBySize(pixel, lib.sizes) : [],
    designs: rows
      .map((d) => {
        const product = lib.products.find((p) => p.id === d.productId);
        const productSizesForDpi = lib.sizes.filter(
          (s) => s.productId === d.productId,
        );
        return {
          designId: d.id,
          productId: d.productId,
          productName: product?.name ?? "Produto",
          active: d.active,
          adjustBySize: d.adjustBySize,
          customLayout: d.textLayout !== null,
          sizes: pixel
            ? artDpiBySize(pixel, productSizesForDpi, null, d.adjustBySize).map(
                (s) => ({
                  ...s,
                  printSpec: specBySize.get(s.sizeId) as PrintSpec,
                }),
              )
            : [],
        };
      })
      .sort((a, b) => Number(b.active) - Number(a.active)),
  };
}

// ── Layout de texto de um modelo ────────────────────────────────────────────

export interface DesignLayoutData {
  designId: string;
  artId: string;
  fileName: string;
  productId: string;
  productName: string;
  /** Tamanho padrão do produto: o layout de texto é desenhado nele (como na loja). */
  size: { id: string; label: string; printSpec: PrintSpec } | null;
  /** Versão web da capa (nunca o original). null = capa ainda não está pronta. */
  image: { url: string; pixelSize: { width: number; height: number } } | null;
  adjust: BackgroundAdjust | undefined;
  productLayout: TextBox[];
  /** null = usa o layout padrão do produto. */
  ownLayout: TextBox[] | null;
  /** O que a cliente muda: herdado do produto (§6.6). */
  rules: DesignRules;
  /** Nomes dos grupos de opções fixos pelas regras do produto. */
  fixedGroupNames: string[];
  /** O que o 3D da loja usa para este modelo (mesmos dados da tela da cliente). */
  preview: {
    productKind: ProductKind;
    groups: OptionGroupView[];
    /** Temas da capa (o envelope do mesmo tema vem marcado, como na loja). */
    themeIds: string[];
    /** Opções que a vendedora escolheu para o modelo (arame...): a cliente abre com elas. */
    optionDefaults: Record<string, string>;
    /** Artes de contracapa das opções. */
    images: Record<string, ImageRef>;
  };
}

export async function getDesignLayout(
  storeId: string,
  artId: string,
  designId: string,
): Promise<DesignLayoutData | null> {
  const data = await withStore(storeId, async (tx) => {
    const [row] = await tx
      .select({
        designId: designs.id,
        artId: coverArts.id,
        fileName: coverArts.fileName,
        usage: coverArts.usage,
        status: coverArts.status,
        webKey: coverArts.webKey,
        pixelWidth: coverArts.pixelWidth,
        pixelHeight: coverArts.pixelHeight,
        productId: products.id,
        productName: products.name,
        productKind: products.kind,
        productLayout: products.defaultTextLayout,
        designRules: products.designRules,
        ownLayout: designs.textLayout,
        adjustBySize: designs.adjustBySize,
        optionDefaults: designs.optionDefaults,
        hiddenOptionIds: designs.hiddenOptionIds,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .innerJoin(products, eq(products.id, designs.productId))
      .where(and(eq(designs.id, designId), eq(designs.coverArtId, artId)));
    if (row?.usage !== "cover") return null;
    // Mesmo critério da loja: o tamanho marcado como padrão; senão o primeiro ativo.
    const [size] = await tx
      .select({
        id: productSizes.id,
        label: productSizes.label,
        printSpec: productSizes.printSpec,
      })
      .from(productSizes)
      .where(
        and(
          eq(productSizes.productId, row.productId),
          eq(productSizes.active, true),
        ),
      )
      .orderBy(desc(productSizes.isDefault), asc(productSizes.position))
      .limit(1);
    const url = row.status === "ready" ? mediaUrl(row.webKey) : null;
    const rules = normalizeDesignRules(row.designRules);
    const fixedGroups = rules.fixedGroupIds.length
      ? await tx
          .select({ name: optionGroups.name })
          .from(optionGroups)
          .where(
            and(
              eq(optionGroups.productId, row.productId),
              inArray(optionGroups.id, rules.fixedGroupIds),
            ),
          )
          .orderBy(asc(optionGroups.position))
      : [];
    const { groups, opts } = await loadGroups(tx, row.productId);
    const themeIds = (
      await tx
        .select({ id: coverArtThemes.themeId })
        .from(coverArtThemes)
        .where(eq(coverArtThemes.coverArtId, row.artId))
    ).map((r) => r.id);
    return {
      designId: row.designId,
      artId: row.artId,
      fileName: row.fileName,
      productId: row.productId,
      productName: row.productName,
      size: size ?? null,
      image:
        url && row.pixelWidth && row.pixelHeight
          ? {
              url,
              pixelSize: { width: row.pixelWidth, height: row.pixelHeight },
            }
          : null,
      adjust: size ? row.adjustBySize[size.id] : undefined,
      productLayout: row.productLayout,
      ownLayout: row.ownLayout,
      rules,
      fixedGroupNames: fixedGroups.map((g) => g.name),
      productKind: row.productKind,
      groups,
      // "Ver como a cliente": só as opções que a vendedora deixou marcadas no modelo.
      opts: modelOptions(opts, row.hiddenOptionIds),
      themeIds,
      optionDefaults: row.optionDefaults,
    };
  });
  if (!data) return null;
  const { productKind, groups, opts, themeIds, optionDefaults, ...rest } = data;
  const backArtIds = opts.flatMap((o) =>
    o.backCover?.kind === "art" ? [o.backCover.artId] : [],
  );
  const [groupViews, images] = await Promise.all([
    toGroupViews(groups, opts),
    resolveImages(storeId, backArtIds, []),
  ]);
  return {
    ...rest,
    preview: {
      productKind,
      groups: groupViews,
      themeIds,
      optionDefaults,
      images,
    },
  };
}

// ── Destaques por produto ───────────────────────────────────────────────────

export interface FeaturedDesign {
  designId: string;
  artId: string;
  fileName: string;
  thumbUrl: string | null;
  featuredPosition: number | null;
}

export async function getProductDesigns(
  storeId: string,
  productId: string,
): Promise<FeaturedDesign[]> {
  const rows = await withStore(storeId, (tx) =>
    tx
      .select({
        designId: designs.id,
        artId: coverArts.id,
        fileName: coverArts.fileName,
        thumbKey: coverArts.thumbKey,
        featuredPosition: designs.featuredPosition,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .where(and(eq(designs.productId, productId), eq(designs.active, true)))
      .orderBy(asc(designs.featuredPosition), desc(coverArts.createdAt)),
  );
  return rows.map((r) => ({
    designId: r.designId,
    artId: r.artId,
    fileName: r.fileName,
    thumbUrl: mediaUrl(r.thumbKey),
    featuredPosition: r.featuredPosition,
  }));
}

/** Quantos destaques cada produto tem (para o resumo da aba). */
export async function featuredCounts(
  storeId: string,
): Promise<Record<string, number>> {
  const rows = await withStore(storeId, (tx) =>
    tx
      .select({ productId: designs.productId })
      .from(designs)
      .where(
        and(isNotNull(designs.featuredPosition), eq(designs.active, true)),
      ),
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.productId] = (out[r.productId] ?? 0) + 1;
  return out;
}

export async function getImport(storeId: string, batchId: string) {
  const [row] = await withStore(storeId, (tx) =>
    tx
      .select()
      .from(importBatches)
      .where(inArray(importBatches.id, [batchId])),
  );
  return row ?? null;
}
