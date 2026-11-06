// Dados do catálogo da loja pública. Tudo passa por `withStore` (RLS da loja).
import "server-only";
import { schema, type Tx, withStore } from "@capaki/db";
import { pieceSize } from "@capaki/print-engine";
import { and, asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { cache } from "react";
import type { ImageRef } from "@/components/editor/contract";
import { listFontsForStore } from "@/lib/fonts/server";
import { mediaUrl } from "@/lib/media";
import { summarizeMaterials } from "./materials-summary";
import { normalizeSearchText, searchTokens } from "./search";
import type {
  CoverChoiceView,
  CustomizeData,
  DesignCardView,
  MaterialSummaryView,
  OptionGroupView,
  ProductCardView,
  SizeView,
  ThemeTileView,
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

/** Minúsculas e sem acento no SQL (mesma ideia de `normalizeSearchText`). */
const ACCENTED = "áàâãäéèêëíìîïóòôõöúùûüçñ";
const PLAIN = "aaaaaeeeeiiiiooooouuuucn";
const normalized = (e: SQL) =>
  sql`translate(lower(${e}), ${ACCENTED}, ${PLAIN})`;

/**
 * Busca de modelos: cada termo precisa aparecer no nome do produto, no nome do arquivo da capa
 * ou num dos temas da capa. Exige `products` na consulta. `undefined` = sem busca.
 */
function designSearch(tokens: string[]): SQL | undefined {
  if (tokens.length === 0) return undefined;
  const hay = normalized(
    sql`concat_ws(' ', ${products.name}, regexp_replace(${coverArts.fileName}, '[-_.]+', ' ', 'g'), (select string_agg(t.name, ' ') from ${schema.coverArtThemes} cat join ${schema.themes} t on t.id = cat.theme_id where cat.cover_art_id = ${coverArts.id}))`,
  );
  return and(...tokens.map((t) => sql`${hay} like ${`%${t}%`}`));
}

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
  themes: ThemeTileView[];
  featured: DesignCardView[];
  totalDesigns: number;
  /** O que a cliente escolhe neste produto (explicação do "Faça você mesmo"). */
  materials: MaterialSummaryView[];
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
        .select({
          id: schema.themes.id,
          name: schema.themes.name,
          count: sql<number>`count(distinct ${designs.id})::int`,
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
        .groupBy(schema.themes.id, schema.themes.name, schema.themes.position)
        .orderBy(asc(schema.themes.position), asc(schema.themes.name));
      // Miniatura de cada tema: o primeiro modelo dele na ordem da grade.
      const themeThumbs = themes.length
        ? await tx
            .selectDistinctOn([schema.coverArtThemes.themeId], {
              themeId: schema.coverArtThemes.themeId,
              thumbKey: coverArts.thumbKey,
              webKey: coverArts.webKey,
            })
            .from(designs)
            .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
            .innerJoin(
              schema.coverArtThemes,
              eq(schema.coverArtThemes.coverArtId, coverArts.id),
            )
            .where(visibleDesign(productId))
            .orderBy(schema.coverArtThemes.themeId, ...designOrder)
        : [];
      const { groups, opts } = await loadGroups(tx, productId);
      return {
        product,
        sizes,
        featured,
        total,
        themes,
        themeThumbs,
        groups,
        opts,
      };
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
      themes: data.themes.map((t) => {
        const th = data.themeThumbs.find((x) => x.themeId === t.id);
        return {
          id: t.id,
          name: t.name,
          count: t.count,
          thumbUrl: mediaUrl(th?.thumbKey ?? th?.webKey ?? null),
        };
      }),
      featured: await toDesignCards(data.featured),
      totalDesigns: data.total,
      materials: summarizeMaterials(
        data.groups.map((g) => ({
          name: g.name,
          kind: g.kind,
          optionNames: data.opts
            .filter((o) => o.groupId === g.id)
            .map((o) => o.name),
        })),
      ),
    };
  },
);

/** Página da grade de modelos (rolagem infinita), opcionalmente filtrada por tema e por busca. */
export async function listDesigns(
  storeId: string,
  productId: string,
  themeId: string | null,
  query: string | null,
  offset: number,
  limit = DESIGNS_PAGE_SIZE,
): Promise<{ cards: DesignCardView[]; nextOffset: number | null }> {
  if (!isUuid(productId) || (themeId !== null && !isUuid(themeId)))
    return { cards: [], nextOffset: null };
  const safeOffset = Math.max(0, Math.floor(offset));
  const where = and(
    visibleDesign(productId),
    designSearch(searchTokens(query)),
  );
  const rows = await withStore(storeId, async (tx) => {
    const base = tx
      .select({
        id: designs.id,
        fileName: coverArts.fileName,
        thumbKey: coverArts.thumbKey,
        webKey: coverArts.webKey,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .innerJoin(products, eq(products.id, designs.productId));
    const filtered = themeId
      ? base
          .innerJoin(
            schema.coverArtThemes,
            and(
              eq(schema.coverArtThemes.coverArtId, coverArts.id),
              eq(schema.coverArtThemes.themeId, themeId),
            ),
          )
          .where(where)
      : base.where(where);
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

/** Busca na loja inteira: produtos cujo nome/descrição têm todos os termos. */
export async function searchStoreProducts(
  storeId: string,
  query: string,
): Promise<ProductCardView[]> {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return [];
  const all = await getStoreProducts(storeId);
  return all.filter((p) => {
    const hay = normalizeSearchText(`${p.name} ${p.description ?? ""}`);
    return tokens.every((t) => hay.includes(t));
  });
}

/**
 * Busca na loja inteira: modelos prontos de todos os produtos ativos ("minimalista" traz de agendas a
 * banners). Cada card leva o link, a proporção e o nome do produto dele.
 */
export async function searchStoreDesigns(
  storeId: string,
  storeSlug: string,
  query: string,
  offset: number,
  limit = DESIGNS_PAGE_SIZE,
): Promise<{ cards: DesignCardView[]; nextOffset: number | null }> {
  const search = designSearch(searchTokens(query));
  if (!search) return { cards: [], nextOffset: null };
  const safeOffset = Math.max(0, Math.floor(offset));
  const { rows, sizes } = await withStore(storeId, async (tx) => {
    const rows = await tx
      .select({
        id: designs.id,
        productId: products.id,
        productName: products.name,
        fileName: coverArts.fileName,
        thumbKey: coverArts.thumbKey,
        webKey: coverArts.webKey,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .innerJoin(products, eq(products.id, designs.productId))
      .where(
        and(
          eq(products.active, true),
          eq(designs.active, true),
          eq(coverArts.status, "ready"),
          eq(coverArts.usage, "cover"),
          sql`exists (select 1 from ${productSizes} where ${productSizes.productId} = ${products.id} and ${productSizes.active})`,
          search,
        ),
      )
      .orderBy(asc(products.position), asc(products.createdAt), ...designOrder)
      .limit(limit + 1)
      .offset(safeOffset);
    const ids = [...new Set(rows.map((r) => r.productId))];
    return { rows, sizes: await activeSizes(tx, ids) };
  });
  const hasMore = rows.length > limit;
  const cards = rows.slice(0, limit).flatMap((r) => {
    const imageUrl = mediaUrl(r.thumbKey ?? r.webKey);
    if (!imageUrl) return [];
    const def = defaultSize(sizes.filter((s) => s.productId === r.productId));
    const piece = def ? pieceSize(def.printSpec) : { width: 3, height: 4 };
    return [
      {
        id: r.id,
        imageUrl,
        name: prettyArtName(r.fileName),
        href: `/${storeSlug}/${r.productId}/personalizar?modelo=${r.id}`,
        aspect: piece.width / piece.height,
        productName: r.productName,
      },
    ];
  });
  return { cards, nextOffset: hasMore ? safeOffset + limit : null };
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
          }
        : null,
    productTextLayout: data.product.defaultTextLayout,
    images,
    fonts,
  };
}
