// Leitura da biblioteca de capas para o painel (sempre via withStore / RLS).
import "server-only";
import { schema, withStore } from "@capaki/db";
import { artDpiBySize, type DpiSize, type SizeDpi } from "@capaki/db/art-dpi";
import { listDpiSizes } from "@capaki/db/catalog";
import type { BackgroundAdjust, PrintSpec } from "@capaki/print-engine";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { mediaUrl } from "@/lib/media";

const {
  coverArts,
  coverArtThemes,
  designs,
  importBatches,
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
