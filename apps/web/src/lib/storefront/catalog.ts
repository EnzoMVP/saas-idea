// Dados do catálogo da loja pública. Tudo passa por `withStore` (RLS da loja).
import "server-only";
import { schema, type Tx, withStore } from "@capaki/db";
import type { WireSpec } from "@capaki/db/schema";
import {
  type DesignRules,
  lockedTextIds,
  modelOptions,
  normalizeDesignRules,
  previewOptionId,
} from "@capaki/domain";
import {
  type BackgroundAdjust,
  type PrintSpec,
  pieceSize,
  type TextBox,
} from "@capaki/print-engine";
import { and, asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { cache } from "react";
import type { FontOption, ImageRef } from "@/components/editor/contract";
import { listFontsForStore } from "@/lib/fonts/server";
import { mediaUrl } from "@/lib/media";
import { summarizeMaterials } from "./materials-summary";
import { normalizeSearchText, searchTokens } from "./search";
import type {
  CoverChoiceView,
  CustomizeData,
  DesignCardView,
  DesignMockupView,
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

/** Capa pronta e disponível no produto do modelo (`cover_arts.product_ids` null = todos). */
const artAvailable = sql`(${coverArts.productIds} is null or ${designs.productId} = any(${coverArts.productIds}))`;

/**
 * Modelos visíveis: ativos (a vendedora pode tirar da loja), com a capa pronta e ainda disponível no
 * produto. `productId` null = de qualquer produto (exige `products` ativo na consulta).
 */
const visibleDesign = (productId: string | null) =>
  and(
    productId ? eq(designs.productId, productId) : eq(products.active, true),
    eq(designs.active, true),
    eq(coverArts.status, "ready"),
    eq(coverArts.usage, "cover"),
    artAvailable,
  );

/**
 * Modelo na categoria `themeId`: a categoria escolhida pela vendedora; modelos antigos (sem categoria)
 * seguem os temas da capa.
 */
const designInTheme = (themeId: SQL | string) =>
  sql`(${designs.themeId} = ${themeId} or (${designs.themeId} is null and exists (select 1 from ${schema.coverArtThemes} cat where cat.cover_art_id = ${coverArts.id} and cat.theme_id = ${themeId})))`;

/** Minúsculas e sem acento no SQL (mesma ideia de `normalizeSearchText`). */
const ACCENTED = "áàâãäéèêëíìîïóòôõöúùûüçñ";
const PLAIN = "aaaaaeeeeiiiiooooouuuucn";
const normalized = (e: SQL) =>
  sql`translate(lower(${e}), ${ACCENTED}, ${PLAIN})`;

/**
 * Busca de modelos: cada termo precisa aparecer no nome do produto, no nome do modelo (ou do arquivo
 * da capa), na categoria do modelo ou num dos temas da capa. Exige `products`. `undefined` = sem busca.
 */
function designSearch(tokens: string[]): SQL | undefined {
  if (tokens.length === 0) return undefined;
  const hay = normalized(
    sql`concat_ws(' ', ${products.name}, ${designs.name}, regexp_replace(${coverArts.fileName}, '[-_.]+', ' ', 'g'), (select t.name from ${schema.themes} t where t.id = ${designs.themeId}), (select string_agg(t.name, ' ') from ${schema.coverArtThemes} cat join ${schema.themes} t on t.id = cat.theme_id where cat.cover_art_id = ${coverArts.id}))`,
  );
  return and(...tokens.map((t) => sql`${hay} like ${`%${t}%`}`));
}

const designOrder = [
  sql`${designs.featuredPosition} asc nulls last`,
  desc(designs.createdAt),
  asc(designs.id),
];

/** Colunas de um modelo para o card (com o mini 3D). */
const designCardCols = {
  id: designs.id,
  productId: designs.productId,
  name: designs.name,
  fileName: coverArts.fileName,
  artId: coverArts.id,
  thumbKey: coverArts.thumbKey,
  webKey: coverArts.webKey,
  w: coverArts.pixelWidth,
  h: coverArts.pixelHeight,
  textLayout: designs.textLayout,
  adjustBySize: designs.adjustBySize,
  optionDefaults: designs.optionDefaults,
  hiddenOptionIds: designs.hiddenOptionIds,
};
type DesignCardRow = {
  id: string;
  productId: string;
  name: string | null;
  fileName: string;
  artId: string;
  thumbKey: string | null;
  webKey: string | null;
  w: number | null;
  h: number | null;
  textLayout: TextBox[] | null;
  adjustBySize: Record<string, BackgroundAdjust>;
  optionDefaults: Record<string, string>;
  hiddenOptionIds: string[];
};

/** Nome do modelo: o da vendedora; modelos antigos usam o nome do arquivo da capa. */
export const designName = (name: string | null, fileName: string) =>
  name?.trim() || prettyArtName(fileName);

/** O que o mini 3D precisa de cada produto: tamanho padrão, layout padrão e o arame. */
interface MockupContext {
  sizeId: string;
  spec: PrintSpec;
  defaultLayout: TextBox[];
  wireGroup: {
    id: string;
    defaultOptionId: string | null;
    options: { id: string; colorHex: string | null; wire: WireSpec | null }[];
  } | null;
  /** Elástico e marca-página do produto: aparecem na prévia do modelo. */
  accessories: {
    id: string;
    kind: "elastic" | "bookmark";
    defaultOptionId: string | null;
    options: { id: string; colorHex: string | null }[];
  }[];
}

/** Grupos que aparecem na prévia (mini 3D) de cada modelo. */
const MOCKUP_GROUP_KINDS = ["wire", "elastic", "bookmark"] as const;

async function mockupContexts(
  tx: Tx,
  productIds: string[],
): Promise<Map<string, MockupContext>> {
  const ids = [...new Set(productIds)];
  const out = new Map<string, MockupContext>();
  if (ids.length === 0) return out;
  const prods = await tx
    .select({ id: products.id, layout: products.defaultTextLayout })
    .from(products)
    .where(inArray(products.id, ids));
  const sizes = await activeSizes(tx, ids);
  const mockupGroups = await tx
    .select()
    .from(optionGroups)
    .where(
      and(
        inArray(optionGroups.productId, ids),
        inArray(optionGroups.kind, [...MOCKUP_GROUP_KINDS]),
      ),
    )
    .orderBy(asc(optionGroups.position), asc(optionGroups.createdAt));
  const wireGroups = mockupGroups.filter((g) => g.kind === "wire");
  const wireOpts = mockupGroups.length
    ? await tx
        .select()
        .from(options)
        .where(
          and(
            inArray(
              options.groupId,
              mockupGroups.map((g) => g.id),
            ),
            eq(options.active, true),
          ),
        )
        .orderBy(asc(options.position), asc(options.createdAt))
    : [];
  for (const p of prods) {
    const size = defaultSize(sizes.filter((s) => s.productId === p.id));
    if (!size) continue;
    const g = wireGroups.find((x) => x.productId === p.id);
    out.set(p.id, {
      sizeId: size.id,
      spec: size.printSpec,
      defaultLayout: p.layout,
      wireGroup: g
        ? {
            id: g.id,
            defaultOptionId: g.defaultOptionId,
            options: wireOpts
              .filter((o) => o.groupId === g.id)
              .map((o) => ({ id: o.id, colorHex: o.colorHex, wire: o.wire })),
          }
        : null,
      accessories: mockupGroups.flatMap((x) =>
        x.productId === p.id && (x.kind === "elastic" || x.kind === "bookmark")
          ? [
              {
                id: x.id,
                kind: x.kind,
                defaultOptionId: x.defaultOptionId,
                options: wireOpts
                  .filter((o) => o.groupId === x.id)
                  .map((o) => ({ id: o.id, colorHex: o.colorHex })),
              },
            ]
          : [],
      ),
    });
  }
  return out;
}

function toDesignCards(
  rows: DesignCardRow[],
  ctx: Map<string, MockupContext>,
  extra?: (r: DesignCardRow) => object,
): DesignCardView[] {
  return rows.flatMap((r) => {
    const imageUrl = mediaUrl(r.thumbKey ?? r.webKey);
    if (!imageUrl) return [];
    const c = ctx.get(r.productId);
    const webUrl = mediaUrl(r.webKey);
    let mockup: DesignMockupView | undefined;
    if (c && webUrl && r.w && r.h) {
      // Cada material na cor que o modelo mostra (só entre as opções que ele deixou marcadas).
      const pick = <T extends { id: string }>(g: {
        id: string;
        defaultOptionId: string | null;
        options: T[];
      }) => {
        const id = previewOptionId(
          g,
          r.optionDefaults[g.id],
          r.hiddenOptionIds,
        );
        return g.options.find((o) => o.id === id);
      };
      const wireOpt = c.wireGroup ? pick(c.wireGroup) : undefined;
      const accessoryHex = (kind: "elastic" | "bookmark") => {
        const g = c.accessories.find((x) => x.kind === kind);
        return (g && pick(g)?.colorHex) ?? null;
      };
      const adjust = r.adjustBySize[c.sizeId];
      mockup = {
        spec: c.spec,
        artId: r.artId,
        image: { url: webUrl, pixelSize: { width: r.w, height: r.h } },
        ...(adjust ? { adjust } : {}),
        textBoxes: r.textLayout ?? c.defaultLayout,
        wireHex: wireOpt?.colorHex ?? null,
        wire: wireOpt?.wire ?? null,
        elasticHex: accessoryHex("elastic"),
        bookmarkHex: accessoryHex("bookmark"),
      };
    }
    return [
      {
        id: r.id,
        imageUrl,
        name: designName(r.name, r.fileName),
        ...(mockup ? { mockup } : {}),
        ...extra?.(r),
      },
    ];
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
      // Capa de cada produto: o modelo escolhido pela vendedora (se ainda visível) ou o primeiro visível.
      // Também é a regra "pelo menos um modelo pronto" (§6.6).
      const covers = ids.length
        ? await tx
            .selectDistinctOn([designs.productId], designCardCols)
            .from(designs)
            .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
            .innerJoin(products, eq(products.id, designs.productId))
            .where(and(inArray(designs.productId, ids), visibleDesign(null)))
            .orderBy(
              designs.productId,
              desc(
                sql`coalesce(${designs.id} = ${products.featuredDesignId}, false)`,
              ),
              ...designOrder,
            )
        : [];
      const ctx = await mockupContexts(tx, ids);
      return { prods, sizes, covers, ctx };
    });
    // Mini 3D do card: o primeiro modelo pronto do produto (o mesmo da página do produto).
    const productOf = new Map(data.covers.map((c) => [c.id, c.productId]));
    const mockups = new Map(
      toDesignCards(data.covers, data.ctx).map((c) => [
        productOf.get(c.id),
        c.mockup,
      ]),
    );

    return data.prods.flatMap((p) => {
      const sizes = data.sizes.filter((s) => s.productId === p.id);
      const cover = data.covers.find((c) => c.productId === p.id);
      // Produto só aparece com tamanho e pelo menos um modelo pronto (§6.6).
      if (sizes.length === 0 || !cover) return [];
      const def = defaultSize(sizes);
      const piece = def ? pieceSize(def.printSpec) : { width: 3, height: 4 };
      return [
        {
          id: p.id,
          name: p.name,
          description: p.description,
          imageUrl: p.photoKey
            ? mediaUrl(p.photoKey, p.updatedAt)
            : mediaUrl(cover.webKey ?? cover.thumbKey),
          aspect: piece.width / piece.height,
          minPriceCents: Math.min(...sizes.map((s) => s.priceCents)),
          sizesCount: sizes.length,
          ...(p.photoKey ? { isPhoto: true } : {}),
          ...(!p.photoKey && mockups.get(p.id)
            ? { mockup: mockups.get(p.id) }
            : {}),
        },
      ];
    });
  },
);

export interface ProductPageData {
  product: { id: string; name: string; description: string | null };
  sizes: SizeView[];
  aspect: number;
  themes: ThemeTileView[];
  featured: DesignCardView[];
  totalDesigns: number;
  /** Capas da loja disponíveis no produto (o "Faça você mesmo" escolhe entre elas). */
  totalCovers: number;
  /** O que a cliente escolhe neste produto (explicação do "Faça você mesmo"). */
  materials: MaterialSummaryView[];
  fonts: FontOption[];
}

/** Capas da biblioteca que a cliente pode usar neste produto. */
const coverAvailable = (productId: string) =>
  and(
    eq(coverArts.status, "ready"),
    eq(coverArts.usage, "cover"),
    sql`(${coverArts.productIds} is null or ${productId}::uuid = any(${coverArts.productIds}))`,
  );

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
        .select(designCardCols)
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
      const [{ covers } = { covers: 0 }] = await tx
        .select({ covers: sql<number>`count(*)::int` })
        .from(coverArts)
        .where(coverAvailable(productId));
      const themeJoin = designInTheme(sql`${schema.themes.id}`);
      const themes = await tx
        .select({
          id: schema.themes.id,
          name: schema.themes.name,
          count: sql<number>`count(distinct ${designs.id})::int`,
        })
        .from(designs)
        .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
        .innerJoin(schema.themes, themeJoin)
        .where(visibleDesign(productId))
        .groupBy(schema.themes.id, schema.themes.name, schema.themes.position)
        .orderBy(asc(schema.themes.position), asc(schema.themes.name));
      // Miniatura de cada categoria: o primeiro modelo dela na ordem da grade.
      const themeThumbs = themes.length
        ? await tx
            .selectDistinctOn([schema.themes.id], {
              themeId: schema.themes.id,
              thumbKey: coverArts.thumbKey,
              webKey: coverArts.webKey,
            })
            .from(designs)
            .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
            .innerJoin(schema.themes, themeJoin)
            .where(visibleDesign(productId))
            .orderBy(schema.themes.id, ...designOrder)
        : [];
      const { groups, opts } = await loadGroups(tx, productId);
      const ctx = await mockupContexts(tx, [productId]);
      return {
        product,
        sizes,
        featured,
        total,
        covers,
        themes,
        themeThumbs,
        groups,
        opts,
        ctx,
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
      featured: toDesignCards(data.featured, data.ctx),
      totalDesigns: data.total,
      totalCovers: data.covers,
      materials: summarizeMaterials(
        data.groups.map((g) => ({
          name: g.name,
          kind: g.kind,
          optionNames: data.opts
            .filter((o) => o.groupId === g.id)
            .map((o) => o.name),
        })),
      ),
      fonts: await listFontsForStore(storeId),
    };
  },
);

/** Página da grade de modelos (rolagem infinita), opcionalmente filtrada por categoria e por busca. */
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
  const { rows, ctx } = await withStore(storeId, async (tx) => {
    const rows = await tx
      .select(designCardCols)
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .innerJoin(products, eq(products.id, designs.productId))
      .where(
        and(
          visibleDesign(productId),
          themeId ? designInTheme(themeId) : undefined,
          designSearch(searchTokens(query)),
        ),
      )
      .orderBy(...designOrder)
      .limit(limit + 1)
      .offset(safeOffset);
    return { rows, ctx: await mockupContexts(tx, [productId]) };
  });
  const hasMore = rows.length > limit;
  return {
    cards: toDesignCards(rows.slice(0, limit), ctx),
    nextOffset: hasMore ? safeOffset + limit : null,
  };
}

/** Busca na loja inteira: produtos (que aparecem na loja) cujo nome/descrição têm todos os termos. */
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
  const { rows, ctx } = await withStore(storeId, async (tx) => {
    const rows = await tx
      .select({ ...designCardCols, productName: products.name })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .innerJoin(products, eq(products.id, designs.productId))
      .where(
        and(
          visibleDesign(null),
          sql`exists (select 1 from ${productSizes} where ${productSizes.productId} = ${products.id} and ${productSizes.active})`,
          search,
        ),
      )
      .orderBy(asc(products.position), asc(products.createdAt), ...designOrder)
      .limit(limit + 1)
      .offset(safeOffset);
    return {
      rows,
      ctx: await mockupContexts(
        tx,
        rows.map((r) => r.productId),
      ),
    };
  });
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const cards = toDesignCards(page, ctx, (r) => {
    const c = ctx.get(r.productId);
    const piece = c ? pieceSize(c.spec) : { width: 3, height: 4 };
    return {
      href: `/${storeSlug}/${r.productId}/personalizar?modelo=${r.id}`,
      aspect: piece.width / piece.height,
      productName: page.find((x) => x.id === r.id)?.productName,
    };
  });
  return { cards, nextOffset: hasMore ? safeOffset + limit : null };
}

/**
 * "Faça você mesmo": as capas da biblioteca disponíveis no produto (sem layout), para a cliente
 * escolher como fundo. Com `themeId`, só as capas daquela categoria. Página a página.
 */
export async function listCoverChoices(
  storeId: string,
  productId: string,
  themeId: string | null,
  offset: number,
  limit = DESIGNS_PAGE_SIZE,
): Promise<{ covers: CoverChoiceView[]; nextOffset: number | null }> {
  if (!isUuid(productId) || (themeId !== null && !isUuid(themeId)))
    return { covers: [], nextOffset: null };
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
      .from(coverArts)
      .where(
        and(
          coverAvailable(productId),
          themeId
            ? sql`exists (select 1 from ${schema.coverArtThemes} cat where cat.cover_art_id = ${coverArts.id} and cat.theme_id = ${themeId})`
            : undefined,
        ),
      )
      .orderBy(desc(coverArts.createdAt), asc(coverArts.id))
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

/** Grupos de opções do produto e as opções ativas (mesma ordem da loja). */
export async function loadGroups(tx: Tx, productId: string) {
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

/** O que a loja (e o 3D do painel) mostram de cada grupo; grupos sem opções ativas somem. */
export async function toGroupViews(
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

/**
 * Tudo que a tela de personalização precisa. `designId` null = "faça você mesmo" (`diyThemeId`: aberto
 * a partir de uma categoria, com as capas dela).
 */
export async function getCustomizeData(
  storeId: string,
  productId: string,
  designId: string | null,
  diyThemeId: string | null = null,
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
      ? [
          ...(design.d.themeId ? [design.d.themeId] : []),
          ...(
            await tx
              .select({ id: schema.coverArtThemes.themeId })
              .from(schema.coverArtThemes)
              .where(eq(schema.coverArtThemes.coverArtId, design.art.id))
          ).map((r) => r.id),
        ]
      : [];
    const [diyTheme] =
      !design && isUuid(diyThemeId)
        ? await tx
            .select({ id: schema.themes.id, name: schema.themes.name })
            .from(schema.themes)
            .where(eq(schema.themes.id, diyThemeId))
        : [];
    return { product, sizes, groups, opts, design, themeIds, diyTheme };
  });
  if (!data) return null;

  // Modelo pronto: só as opções que a vendedora deixou marcadas no modelo (§6.6).
  const opts = data.design
    ? modelOptions(data.opts, data.design.d.hiddenOptionIds)
    : data.opts;
  const backArtIds = opts.flatMap((o) =>
    o.backCover?.kind === "art" ? [o.backCover.artId] : [],
  );
  const [groups, images, fonts] = await Promise.all([
    toGroupViews(data.groups, opts),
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
            name: designName(d.d.name, d.art.fileName),
            artId: d.art.id,
            themeIds: [...new Set(data.themeIds)],
            textLayout: d.d.textLayout ?? data.product.defaultTextLayout,
            adjustBySize: d.d.adjustBySize,
            rules: normalizeDesignRules(data.product.designRules),
            lockedTextIds: [
              ...lockedTextIds(
                d.d.textLayout ?? data.product.defaultTextLayout,
                data.product.defaultTextLayout,
              ),
            ],
            optionDefaults: d.d.optionDefaults,
          }
        : null,
    diyTheme: data.diyTheme ?? null,
    productTextLayout: data.product.defaultTextLayout,
    images,
    fonts,
  };
}

// ── Painel: modelos prontos de um produto (§6.6) ────────────────────────────

export interface PanelModelView extends DesignCardView {
  /** A vendedora deixou o modelo na loja. */
  active: boolean;
  /** Ativo e com a capa disponível: a cliente vê. */
  visible: boolean;
  themeName: string | null;
}

/** Todos os modelos do produto (também os fora da loja), com o mini 3D. */
export async function listPanelModels(
  storeId: string,
  productId: string,
): Promise<PanelModelView[]> {
  if (!isUuid(productId)) return [];
  const { rows, ctx } = await withStore(storeId, async (tx) => {
    const rows = await tx
      .select({
        ...designCardCols,
        active: designs.active,
        visible: sql<boolean>`(${coverArts.status} = 'ready' and ${artAvailable})`,
        themeName: sql<
          string | null
        >`coalesce((select t.name from ${schema.themes} t where t.id = ${designs.themeId}), (select string_agg(t.name, ', ') from ${schema.coverArtThemes} cat join ${schema.themes} t on t.id = cat.theme_id where cat.cover_art_id = ${coverArts.id}))`,
      })
      .from(designs)
      .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
      .where(
        and(eq(designs.productId, productId), eq(coverArts.usage, "cover")),
      )
      .orderBy(desc(designs.active), ...designOrder);
    return { rows, ctx: await mockupContexts(tx, [productId]) };
  });
  return toDesignCards(rows, ctx, (r) => {
    const row = rows.find((x) => x.id === r.id);
    return {
      active: row?.active ?? false,
      visible: !!row?.active && !!row.visible,
      themeName: row?.themeName ?? null,
    };
  }) as PanelModelView[];
}

export interface ModelEditorData {
  product: { id: string; name: string };
  /** Tamanho padrão: o modelo é montado nele (os outros tamanhos se ajustam sozinhos). */
  sizeId: string;
  sizeLabel: string;
  spec: PrintSpec;
  defaultLayout: TextBox[];
  wireGroup: {
    id: string;
    name: string;
    defaultOptionId: string | null;
    options: {
      id: string;
      name: string;
      colorHex: string | null;
      wire: WireSpec | null;
    }[];
  } | null;
  themes: { id: string; name: string }[];
  fonts: FontOption[];
  totalCovers: number;
  /** Capas do produto ainda em preparo no servidor: aparecem na escolha quando ficarem prontas. */
  preparingCovers: number;
  /** Capas do produto que o servidor não conseguiu preparar (a vendedora vê o motivo em Capas). */
  failedCovers: number;
  /** O que a cliente muda: herdado do produto, vale para este modelo (§6.6). */
  rules: DesignRules;
  /** Nomes dos grupos de opções fixos pelas regras do produto. */
  fixedGroupNames: string[];
  /**
   * Materiais do produto (grupos de opções) para a vendedora desmarcar o que a cliente não troca neste
   * modelo. `fixed`: o produto já fixa o grupo (a cliente não troca em modelo nenhum).
   */
  optionGroups: {
    id: string;
    name: string;
    kind: string;
    fixed: boolean;
    defaultOptionId: string | null;
    options: {
      id: string;
      name: string;
      colorHex: string | null;
      imageUrl: string | null;
    }[];
  }[];
  model: {
    id: string;
    name: string;
    themeId: string | null;
    active: boolean;
    cover: CoverChoiceView;
    wireOptionId: string | null;
    /** Opções do produto que a vendedora tirou deste modelo. */
    hiddenOptionIds: string[];
    textBoxes: TextBox[];
    adjust?: BackgroundAdjust;
  } | null;
}

/** Tela "Criar novo modelo" / editar modelo. `designId` null = novo. */
export async function getModelEditorData(
  storeId: string,
  productId: string,
  designId: string | null,
): Promise<ModelEditorData | null> {
  if (!isUuid(productId) || (designId !== null && !isUuid(designId)))
    return null;
  const data = await withStore(storeId, async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(eq(products.id, productId));
    if (!product) return null;
    const size = defaultSize(await activeSizes(tx, [productId]));
    if (!size) return { product, size: null } as const;
    const [wireGroup] = await tx
      .select()
      .from(optionGroups)
      .where(
        and(
          eq(optionGroups.productId, productId),
          eq(optionGroups.kind, "wire"),
        ),
      )
      .orderBy(asc(optionGroups.position), asc(optionGroups.createdAt))
      .limit(1);
    const wireOpts = wireGroup
      ? await tx
          .select()
          .from(options)
          .where(
            and(eq(options.groupId, wireGroup.id), eq(options.active, true)),
          )
          .orderBy(asc(options.position), asc(options.createdAt))
      : [];
    const themes = await tx
      .select({ id: schema.themes.id, name: schema.themes.name })
      .from(schema.themes)
      .orderBy(asc(schema.themes.position), asc(schema.themes.name));
    const rules = normalizeDesignRules(product.designRules);
    const fixedGroups = rules.fixedGroupIds.length
      ? await tx
          .select({ name: optionGroups.name })
          .from(optionGroups)
          .where(
            and(
              eq(optionGroups.productId, productId),
              inArray(optionGroups.id, rules.fixedGroupIds),
            ),
          )
          .orderBy(asc(optionGroups.position))
      : [];
    const [
      { covers, preparing, failed } = { covers: 0, preparing: 0, failed: 0 },
    ] = await tx
      .select({
        covers: sql<number>`(count(*) filter (where ${coverArts.status} = 'ready'))::int`,
        preparing: sql<number>`(count(*) filter (where ${coverArts.status} = 'processing'))::int`,
        failed: sql<number>`(count(*) filter (where ${coverArts.status} = 'failed'))::int`,
      })
      .from(coverArts)
      .where(
        and(
          eq(coverArts.usage, "cover"),
          sql`(${coverArts.productIds} is null or ${productId}::uuid = any(${coverArts.productIds}))`,
        ),
      );
    const [model] = designId
      ? await tx
          .select({ d: designs, art: coverArts })
          .from(designs)
          .innerJoin(coverArts, eq(coverArts.id, designs.coverArtId))
          .where(
            and(eq(designs.id, designId), eq(designs.productId, productId)),
          )
      : [];
    if (designId && !model) return null;
    const loaded = await loadGroups(tx, productId);
    return {
      product,
      size,
      loaded,
      wireGroup: wireGroup ? { ...wireGroup, opts: wireOpts } : null,
      themes,
      covers,
      preparing,
      failed,
      rules,
      fixedGroupNames: fixedGroups.map((g) => g.name),
      model: model ?? null,
    } as const;
  });
  if (!data) return null;
  const { size } = data;
  if (!size) return null;
  const m = data.model;
  const textBoxes = m?.d.textLayout ?? data.product.defaultTextLayout;
  const webUrl = m ? mediaUrl(m.art.webKey) : null;
  const thumbUrl = m ? mediaUrl(m.art.thumbKey ?? m.art.webKey) : null;
  const wg = data.wireGroup;
  const adjust = m?.d.adjustBySize[size.id];
  const groupViews = await toGroupViews(data.loaded.groups, data.loaded.opts);
  return {
    product: { id: data.product.id, name: data.product.name },
    sizeId: size.id,
    sizeLabel: size.label,
    spec: size.printSpec,
    defaultLayout: data.product.defaultTextLayout,
    wireGroup: wg
      ? {
          id: wg.id,
          name: wg.name,
          defaultOptionId: wg.defaultOptionId,
          options: wg.opts.map((o) => ({
            id: o.id,
            name: o.name,
            colorHex: o.colorHex,
            wire: o.wire,
          })),
        }
      : null,
    themes: data.themes,
    fonts: await listFontsForStore(
      storeId,
      textBoxes.map((b) => b.fontId),
    ),
    totalCovers: data.covers,
    preparingCovers: data.preparing,
    failedCovers: data.failed,
    rules: data.rules,
    fixedGroupNames: data.fixedGroupNames,
    optionGroups: groupViews.map((g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind,
      fixed: data.rules.fixedGroupIds.includes(g.id),
      defaultOptionId: g.defaultOptionId,
      options: g.options.map((o) => ({
        id: o.id,
        name: o.name,
        colorHex: o.colorHex,
        imageUrl: o.photoUrl ?? o.patternImageUrl ?? o.spreadImageUrl ?? null,
      })),
    })),
    model:
      m && webUrl && thumbUrl && m.art.pixelWidth && m.art.pixelHeight
        ? {
            id: m.d.id,
            name: designName(m.d.name, m.art.fileName),
            themeId: m.d.themeId,
            active: m.d.active,
            cover: {
              artId: m.art.id,
              name: prettyArtName(m.art.fileName),
              thumbUrl,
              image: {
                url: webUrl,
                pixelSize: {
                  width: m.art.pixelWidth,
                  height: m.art.pixelHeight,
                },
              },
            },
            wireOptionId: wg ? (m.d.optionDefaults[wg.id] ?? null) : null,
            hiddenOptionIds: m.d.hiddenOptionIds,
            textBoxes,
            ...(adjust ? { adjust } : {}),
          }
        : null,
  };
}
