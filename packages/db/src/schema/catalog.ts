import type {
  BackCover,
  BackgroundAdjust,
  PrintSpec,
  TextBox,
} from "@capaki/print-engine";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  createdAt,
  id,
  RUNTIME_ROLE,
  storeId,
  tenantPolicy,
  updatedAt,
} from "./_shared";
import { stores } from "./stores";

export const PRODUCT_KINDS = ["agenda", "caderno", "planner", "outro"] as const;

/** Produto (agenda, caderno, planner...). */
export const products = pgTable(
  "products",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    name: text("name").notNull(),
    kind: text("kind", { enum: PRODUCT_KINDS }).notNull(),
    description: text("description"),
    photoKey: text("photo_key"),
    position: integer("position").notNull().default(0),
    active: boolean("active").notNull().default(true),
    /** Layout de texto padrão aplicado a todos os modelos do produto (até 5 caixas). Posições em mm relativas ao tamanho padrão. */
    defaultTextLayout: jsonb("default_text_layout")
      .$type<TextBox[]>()
      .notNull()
      .default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_store_idx").on(t.storeId, t.position),
    tenantPolicy(),
  ],
).enableRLS();

/** Tamanho de um produto: gabarito próprio, tipo de capa fixo e preço. */
export const productSizes = pgTable(
  "product_sizes",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    presetKey: text("preset_key"),
    printSpec: jsonb("print_spec").$type<PrintSpec>().notNull(),
    priceCents: integer("price_cents").notNull(),
    position: integer("position").notNull().default(0),
    isDefault: boolean("is_default").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("product_sizes_product_idx").on(t.productId), tenantPolicy()],
).enableRLS();

export const OPTION_GROUP_KINDS = [
  "wire", // arame: itens têm cor (3D)
  "back_cover", // contracapa: itens definem a peça de trás
  "interior", // miolo: itens podem ter imagem de página aberta (3D)
  "info", // demais (calendário, tipo de página...): só informativos
] as const;
export type OptionGroupKind = (typeof OPTION_GROUP_KINDS)[number];

export const optionGroups = pgTable(
  "option_groups",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: OPTION_GROUP_KINDS }).notNull(),
    position: integer("position").notNull().default(0),
    defaultOptionId: uuid("default_option_id"),
    createdAt: createdAt(),
  },
  (t) => [index("option_groups_product_idx").on(t.productId), tenantPolicy()],
).enableRLS();

export const options = pgTable(
  "options",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    groupId: uuid("group_id")
      .notNull()
      .references(() => optionGroups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    photoKey: text("photo_key"),
    /** Grupo `wire`: cor do arame no 3D. */
    colorHex: text("color_hex"),
    /** Grupo `back_cover`: como a contracapa é montada. */
    backCover: jsonb("back_cover").$type<BackCover>(),
    /** Grupo `interior`: imagem de página aberta (página dupla) para o 3D. */
    spreadImageKey: text("spread_image_key"),
    position: integer("position").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("options_group_idx").on(t.groupId), tenantPolicy()],
).enableRLS();

/** Temas (categorias de capas): ursinho, flores, escritório... */
export const themes = pgTable(
  "themes",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("themes_store_idx").on(t.storeId), tenantPolicy()],
).enableRLS();

/** Arte de capa (ou de contracapa) na biblioteca da vendedora. */
export const coverArts = pgTable(
  "cover_arts",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    /** `cover` = capa (frente); `back` = biblioteca de contracapas. */
    usage: text("usage", { enum: ["cover", "back"] })
      .notNull()
      .default("cover"),
    fileName: text("file_name").notNull(),
    sha256: text("sha256"),
    /** Original (PNG/JPEG sRGB) no armazenamento; nunca enviado ao navegador. */
    originalKey: text("original_key"),
    bytes: bigint("bytes", { mode: "number" }),
    pixelWidth: integer("pixel_width"),
    pixelHeight: integer("pixel_height"),
    /** Versão otimizada para web (~1200px) e miniatura (~400px). */
    webKey: text("web_key"),
    thumbKey: text("thumb_key"),
    status: text("status", {
      enum: ["uploading", "processing", "ready", "failed"],
    })
      .notNull()
      .default("uploading"),
    error: text("error"),
    /** null = disponível em todos os produtos. */
    productIds: uuid("product_ids").array(),
    importBatchId: uuid("import_batch_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("cover_arts_store_idx").on(t.storeId, t.createdAt),
    uniqueIndex("cover_arts_store_sha_key").on(t.storeId, t.sha256),
    tenantPolicy(),
  ],
).enableRLS();

export const coverArtThemes = pgTable(
  "cover_art_themes",
  {
    storeId: storeId(() => stores.id),
    coverArtId: uuid("cover_art_id")
      .notNull()
      .references(() => coverArts.id, { onDelete: "cascade" }),
    themeId: uuid("theme_id")
      .notNull()
      .references(() => themes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.coverArtId, t.themeId] }), tenantPolicy()],
).enableRLS();

/**
 * Modelo pronto = capa + produto (+ layout de texto e enquadramento opcionais).
 * Criado automaticamente para cada capa disponível em cada produto.
 */
export const designs = pgTable(
  "designs",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    coverArtId: uuid("cover_art_id")
      .notNull()
      .references(() => coverArts.id, { onDelete: "cascade" }),
    /** null = usa o layout padrão do produto. */
    textLayout: jsonb("text_layout").$type<TextBox[]>(),
    /** Enquadramento manual por tamanho: { [productSizeId]: BackgroundAdjust }. */
    adjustBySize: jsonb("adjust_by_size")
      .$type<Record<string, BackgroundAdjust>>()
      .notNull()
      .default({}),
    /** Destaque no produto (menor = primeiro). null = não é destaque. */
    featuredPosition: integer("featured_position"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("designs_product_art_key").on(t.productId, t.coverArtId),
    index("designs_featured_idx").on(t.productId, t.featuredPosition),
    tenantPolicy(),
  ],
).enableRLS();

export const FONT_CATEGORIES = [
  "manuscritas",
  "delicadas",
  "divertidas",
  "elegantes",
  "modernas",
] as const;

/**
 * Fontes. store_id null = fonte padrão da plataforma (sem RLS de loja; leitura via conexão de sistema).
 * Fontes enviadas pela vendedora são privadas da loja.
 */
export const fonts = pgTable(
  "fonts",
  {
    id: id(),
    storeId: uuid("store_id").references(() => stores.id, {
      onDelete: "cascade",
    }),
    /** Só fontes da plataforma: id público `platform:<slug>` (gravado em TextBox.fontId). */
    slug: text("slug"),
    family: text("family").notNull(),
    source: text("source", {
      enum: ["platform", "google", "upload"],
    }).notNull(),
    category: text("category", { enum: FONT_CATEGORIES }),
    /** Arquivo .ttf/.otf/.woff2 no armazenamento (usado pelo editor e pelo PDF). */
    fileKey: text("file_key").notNull(),
    licenseConfirmed: boolean("license_confirmed").notNull().default(false),
    position: integer("position").notNull().default(0),
    /** Removida pela vendedora: some do editor, mas o arquivo continua servido para pedidos antigos. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("fonts_store_idx").on(t.storeId),
    uniqueIndex("fonts_platform_slug_key")
      .on(t.slug)
      .where(sql`store_id IS NULL`),
    pgPolicy("tenant_or_platform", {
      for: "all",
      to: RUNTIME_ROLE,
      using: sql`store_id IS NULL OR store_id = nullif(current_setting('app.store_id', true), '')::uuid`,
      withCheck: sql`store_id = nullif(current_setting('app.store_id', true), '')::uuid`,
    }),
  ],
).enableRLS();

/** Lote de importação de capas (upload em massa). */
export const importBatches = pgTable(
  "import_batches",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    source: text("source", { enum: ["browser", "server_zip"] }).notNull(),
    /** Biblioteca de destino das capas do lote (frente ou contracapa). */
    usage: text("usage", { enum: ["cover", "back"] })
      .notNull()
      .default("cover"),
    zipKey: text("zip_key"),
    status: text("status", {
      enum: ["uploading", "processing", "done", "failed"],
    })
      .notNull()
      .default("uploading"),
    total: integer("total").notNull().default(0),
    processed: integer("processed").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    themeIds: uuid("theme_ids").array(),
    /** Relatório final: DPI baixo por tamanho, falhas etc. */
    report: jsonb("report"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("import_batches_store_idx").on(t.storeId), tenantPolicy()],
).enableRLS();
