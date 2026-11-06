// Dados do catálogo da loja pública. Tudo passa por `withStore` (RLS da loja).
import "server-only";
import { schema, type Tx, withStore } from "@capaki/db";
import { lockedTextIds, normalizeDesignRules } from "@capaki/domain";
import { pieceSize } from "@capaki/print-engine";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import type { ImageRef } from "@/components/editor/contract";
import { listFontsForStore } from "@/lib/fonts/server";
import { mediaUrl } from "@/lib/media";
import type {
  CoverChoiceView,
  CustomizeData,
  DesignCardView,
  OptionGroupView,
  ProductCardView,
  SizeView,
} from "./types";

const { products, productSizes, optionGroups, options, designs, coverArts } =
  schema;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string | null | undefined): s is string =>
  !!s && UUID_RE.test(s);

export const DESIGNS_PAGE_SIZE = 24;

/** "ursinho-azul_02.png" → "Ursinho azul 02". */
export function prettyArtName(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
  const t = base.trim() || "Modelo";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

async function activeSizes(tx: Tx, productIds: string[]) {
  if (productIds.length === 0) return [];
  return tx
    .select()
    .from(productSizes)
    .where(
      and(
        inArray(productSizes.productId, productIds),
        eq(productSizes.active, true),
      ),
    )
    .orderBy(asc(productSizes.position), asc(productSizes.createdAt));
}

function toSizeView(s: typeof productSizes.$inferSelect): SizeView {
  return {
    id: s.id,
    label: s.label,
    priceCents: s.priceCents,
    spec: s.printSpec,
    isDefault: s.isDefault,
  };
}

function defaultSize<T extends { isDefault: boolean }>(
  sizes: T[],
): T | undefined {
  return sizes.find((s) => s.isDefault) ?? sizes[0];
}

/** Modelos visíveis de um produto: ativos e com a arte pronta. */
const visibleDesign = (productId: string) =>
  and(
    eq(designs.productId, productId),
    eq(designs.active, true),
    eq(coverArts.status, "ready"),
    eq(coverArts.usage, "cover"),
  );

const designOrder = [
  sql`${designs.featuredPosition} asc nulls last`,
  desc(designs.createdAt),
  asc(designs.id),
];

async function toDesignCards(
  rows: {
    id: string;
    fileName: string;
    thumbKey: string | null;
    webKey: string | null;
  }[],
): Promise<DesignCardView[]> {
  return rows.flatMap((r) => {
    const imageUrl = mediaUrl(r.thumbKey ?? r.webKey);
    return imageUrl
      ? [{ id: r.id, imageUrl, name: prettyArtName(r.fileName) }]
      : [];
  });
}

/** Página inicial da loja: produtos ativos com foto (ou um modelo em destaque) e "a partir de". */
export const getStoreProducts = cache(
  async (storeId: string): Promise<ProductCardView[]> => {
    const data = await withStore(storeId, async (tx) => {
      const prods = await tx
        .select()
        .from(products)
        .where(eq(products.active, true))
        .orderBy(asc(products.position), asc(products.createdAt));
      const ids = prods.map((p) => p.id);
      const sizes = await activeSizes(tx, ids);
      const withoutPhoto = prods.filter((p) => !p.photoKey).map((p) => p.id);
      const covers = withoutPhoto.length
        ? await tx
            .selectDistinctOn([designs.productId], {
              productId: designs.productId,
              thumbKey: coverArts.thumbKey,
              webKey: coverArts.webKey,
            })
            .from(designs)
            .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
            .where(
              and(
                inArray(designs.productId, withoutPhoto),
                eq(designs.active, true),
                eq(coverArts.status, "ready"),
              ),
            )
            .orderBy(designs.productId, ...designOrder)
        : [];
      return { prods, sizes, covers };
    });

    return Promise.all(
      data.prods.flatMap((p) => {
        const sizes = data.sizes.filter((s) => s.productId === p.id);
        if (sizes.length === 0) return [];
        const def = defaultSize(sizes);
        const piece = def ? pieceSize(def.printSpec) : { width: 3, height: 4 };
        const cover = data.covers.find((c) => c.productId === p.id);
        const key = p.photoKey ?? cover?.webKey ?? cover?.thumbKey ?? null;
        return [
          (async () => ({
            id: p.id,
            name: p.name,
            description: p.description,
            imageUrl: p.photoKey
              ? mediaUrl(p.photoKey, p.updatedAt)
              : mediaUrl(key),
            aspect: piece.width / piece.height,
            minPriceCents: Math.min(...sizes.map((s) => s.priceCents)),
            sizesCount: sizes.length,
          }))(),
        ];
      }),
    );
  },
);

export interface ProductPageData {
  product: { id: string; name: string; description: string | null };
  sizes: SizeView[];
  aspect: number;
  themes: { id: string; name: string }[];
  featured: DesignCardView[];
  totalDesigns: number;
}

export const getProductPage = cache(
  async (
    storeId: string,
    productId: string,
  ): Promise<ProductPageData | null> => {
    if (!isUuid(productId)) return null;
    const data = await withStore(storeId, async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, productId), eq(products.active, true)));
      if (!product) return null;
      const sizes = await activeSizes(tx, [productId]);
      if (sizes.length === 0) return null;
      const featured = await tx
        .select({
          id: designs.id,
          fileName: coverArts.fileName,
          thumbKey: coverArts.thumbKey,
          webKey: coverArts.webKey,
        })
        .from(designs)
        .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
        .where(
          and(
            visibleDesign(productId),
            sql`${designs.featuredPosition} is not null`,
          ),
        )
        .orderBy(...designOrder)
        .limit(12);
      const [{ total } = { total: 0 }] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(designs)
        .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
        .where(visibleDesign(productId));
      const themes = await tx
        .selectDistinct({
          id: schema.themes.id,
          name: schema.themes.name,
          position: schema.themes.position,
        })
        .from(schema.themes)
        .innerJoin(
          schema.coverArtThemes,
          eq(schema.coverArtThemes.themeId, schema.themes.id),
        )
        .innerJoin(
          coverArts,
          eq(coverArts.id, schema.coverArtThemes.coverArtId),
        )
        .innerJoin(designs, eq(designs.coverArtId, coverArts.id))
        .where(visibleDesign(productId))
        .orderBy(asc(schema.themes.position), asc(schema.themes.name));
      return { product, sizes, featured, total, themes };
    });
    if (!data) return null;
    const def = defaultSize(data.sizes);
    const piece = def ? pieceSize(def.printSpec) : { width: 3, height: 4 };
    return {
      product: {
        id: data.product.id,
        name: data.product.name,
        description: data.product.description,
      },
      sizes: data.sizes.map(toSizeView),
      aspect: piece.width / piece.height,
      themes: data.themes.map(({ id, name }) => ({ id, name })),
      featured: await toDesignCards(data.featured),
      totalDesigns: data.total,
    };
  },
);

/** Página da grade de modelos (rolagem infinita), opcionalmente filtrada por tema. */
export async function listDesigns(
  storeId: string,
  productId: string,
  themeId: string | null,
  offset: number,
  limit = DESIGNS_PAGE_SIZE,
): Promise<{ cards: DesignCardView[]; nextOffset: number | null }> {
  if (!isUuid(productId) || (themeId !== null && !isUuid(themeId)))
    return { cards: [], nextOffset: null };
  const safeOffset = Math.max(0, Math.floor(offset));
  const rows = await withStore(storeId, async (tx) => {
    const base = tx
      .select({
        id: designs.id,
        fileName: coverArts.fileName,
        thumbKey: coverArts.thumbKey,
        webKey: coverArts.webKey,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId));
    const filtered = themeId
      ? base
          .innerJoin(
            schema.coverArtThemes,
            and(
              eq(schema.coverArtThemes.coverArtId, coverArts.id),
              eq(schema.coverArtThemes.themeId, themeId),
            ),
          )
          .where(visibleDesign(productId))
      : base.where(visibleDesign(productId));
    return filtered
      .orderBy(...designOrder)
      .limit(limit + 1)
      .offset(safeOffset);
  });
  const hasMore = rows.length > limit;
  return {
    cards: await toDesignCards(rows.slice(0, limit)),
    nextOffset: hasMore ? safeOffset + limit : null,
  };
}

/**
 * "Faça você mesmo": as capas da loja para este produto (as mesmas dos modelos prontos, sem o layout),
 * para a cliente escolher como fundo. Página a página, na ordem da grade de modelos.
 */
export async function listCoverChoices(
  storeId: string,
  productId: string,
  offset: number,
  limit = DESIGNS_PAGE_SIZE,
): Promise<{ covers: CoverChoiceView[]; nextOffset: number | null }> {
  if (!isUuid(productId)) return { covers: [], nextOffset: null };
  const safeOffset = Math.max(0, Math.floor(offset));
  const rows = await withStore(storeId, (tx) =>
    tx
      .select({
        artId: coverArts.id,
        fileName: coverArts.fileName,
        thumbKey: coverArts.thumbKey,
        webKey: coverArts.webKey,
        w: coverArts.pixelWidth,
        h: coverArts.pixelHeight,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .where(visibleDesign(productId))
      .orderBy(...designOrder)
      .limit(limit + 1)
      .offset(safeOffset),
  );
  const hasMore = rows.length > limit;
  const covers = rows.slice(0, limit).flatMap((r) => {
    const url = mediaUrl(r.webKey);
    const thumbUrl = mediaUrl(r.thumbKey ?? r.webKey);
    if (!url || !thumbUrl || !r.w || !r.h) return [];
    return [
      {
        artId: r.artId,
        name: prettyArtName(r.fileName),
        thumbUrl,
        image: { url, pixelSize: { width: r.w, height: r.h } },
      },
    ];
  });
  return { covers, nextOffset: hasMore ? safeOffset + limit : null };
}

async function loadGroups(tx: Tx, productId: string) {
  const groups = await tx
    .select()
    .from(optionGroups)
    .where(eq(optionGroups.productId, productId))
    .orderBy(asc(optionGroups.position), asc(optionGroups.createdAt));
  const opts = groups.length
    ? await tx
        .select()
        .from(options)
        .where(
          and(
            inArray(
              options.groupId,
              groups.map((g) => g.id),
            ),
            eq(options.active, true),
          ),
        )
        .orderBy(asc(options.position), asc(options.createdAt))
    : [];
  return { groups, opts };
}

async function toGroupViews(
  groups: (typeof optionGroups.$inferSelect)[],
  opts: (typeof options.$inferSelect)[],
): Promise<OptionGroupView[]> {
  const views = await Promise.all(
    groups.map(async (g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind,
      defaultOptionId: g.defaultOptionId,
      options: await Promise.all(
        opts
          .filter((o) => o.groupId === g.id)
          .map(async (o) => ({
            id: o.id,
            name: o.name,
            photoUrl: mediaUrl(o.photoKey),
            colorHex: o.colorHex,
            wire: o.wire,
            backCover: o.backCover,
            spreadImageUrl: mediaUrl(o.spreadImageKey),
            interiorLayout: o.interiorLayout,
            patternImageUrl: mediaUrl(o.patternImageKey),
            themeId: o.themeId,
          })),
      ),
    })),
  );
  return views.filter((g) => g.options.length > 0);
}

/** Imagens (versão web) das artes e envios da cliente referenciados por capas. */
export async function resolveImages(
  storeId: string,
  artIds: string[],
  uploadIds: string[],
): Promise<Record<string, ImageRef>> {
  const arts = artIds.filter(isUuid);
  const ups = uploadIds.filter(isUuid);
  if (arts.length === 0 && ups.length === 0) return {};
  const rows = await withStore(storeId, async (tx) => {
    const a = arts.length
      ? await tx
          .select({
            id: coverArts.id,
            key: coverArts.webKey,
            w: coverArts.pixelWidth,
            h: coverArts.pixelHeight,
          })
          .from(coverArts)
          .where(
            and(inArray(coverArts.id, arts), eq(coverArts.status, "ready")),
          )
      : [];
    const u = ups.length
      ? await tx
          .select({
            id: schema.customerUploads.id,
            key: schema.customerUploads.webKey,
            w: schema.customerUploads.pixelWidth,
            h: schema.customerUploads.pixelHeight,
          })
          .from(schema.customerUploads)
          .where(
            and(
              inArray(schema.customerUploads.id, ups),
              eq(schema.customerUploads.status, "ready"),
            ),
          )
      : [];
    return [...a, ...u];
  });
  const out: Record<string, ImageRef> = {};
  for (const r of rows) {
    const url = mediaUrl(r.key);
    if (!url || !r.w || !r.h) continue;
    out[r.id] = { url, pixelSize: { width: r.w, height: r.h } };
  }
  return out;
}

/** Tudo que a tela de personalização precisa. `designId` null = "faça você mesmo". */
export async function getCustomizeData(
  storeId: string,
  productId: string,
  designId: string | null,
): Promise<CustomizeData | null> {
  if (!isUuid(productId) || (designId !== null && !isUuid(designId)))
    return null;
  const data = await withStore(storeId, async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.active, true)));
    if (!product) return null;
    const sizes = await activeSizes(tx, [productId]);
    if (sizes.length === 0) return null;
    const { groups, opts } = await loadGroups(tx, productId);
    let design: {
      d: typeof designs.$inferSelect;
      art: typeof coverArts.$inferSelect;
    } | null = null;
    if (designId) {
      const [row] = await tx
        .select({ d: designs, art: coverArts })
        .from(designs)
        .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
        .where(and(eq(designs.id, designId), visibleDesign(productId)));
      if (!row) return null;
      design = row;
    }
    const themeIds = design
      ? (
          await tx
            .select({ id: schema.coverArtThemes.themeId })
            .from(schema.coverArtThemes)
            .where(eq(schema.coverArtThemes.coverArtId, design.art.id))
        ).map((r) => r.id)
      : [];
    return { product, sizes, groups, opts, design, themeIds };
  });
  if (!data) return null;

  const backArtIds = data.opts.flatMap((o) =>
    o.backCover?.kind === "art" ? [o.backCover.artId] : [],
  );
  const [groups, images, fonts] = await Promise.all([
    toGroupViews(data.groups, data.opts),
    resolveImages(
      storeId,
      [...(data.design ? [data.design.art.id] : []), ...backArtIds],
      [],
    ),
    listFontsForStore(storeId),
  ]);
  const layoutSize = defaultSize(data.sizes);
  const d = data.design;
  return {
    product: {
      id: data.product.id,
      name: data.product.name,
      kind: data.product.kind,
    },
    sizes: data.sizes.map(toSizeView),
    layoutSizeId: layoutSize?.id ?? "",
    groups,
    design:
      d && images[d.art.id]
        ? {
            id: d.d.id,
            name: prettyArtName(d.art.fileName),
            artId: d.art.id,
            themeIds: data.themeIds,
            textLayout: d.d.textLayout ?? data.product.defaultTextLayout,
            adjustBySize: d.d.adjustBySize,
            rules: normalizeDesignRules(data.product.designRules),
            lockedTextIds: [
              ...lockedTextIds(
                d.d.textLayout ?? data.product.defaultTextLayout,
                data.product.defaultTextLayout,
              ),
            ],
          }
        : null,
    productTextLayout: data.product.defaultTextLayout,
    images,
    fonts,
  };
}
