import type { OrderStatus } from "@capaki/domain";
import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, storeId, tenantPolicy, updatedAt } from "./_shared";
import type { OptionGroupKind } from "./catalog";
import { stores } from "./stores";

/** Opção escolhida, copiada no momento do pedido (o catálogo pode mudar depois). */
export interface ChosenOption {
  groupId: string;
  groupName: string;
  groupKind: OptionGroupKind;
  optionId: string;
  optionName: string;
  colorHex?: string | null;
  /**
   * Arquivo da própria cliente no lugar das opções da vendedora (miolo ou envelope, "faça você mesmo").
   * Segue anexado ao pedido como enviado; a vendedora baixa o original (§4.3).
   */
  customerFile?: ChosenCustomerFile;
}

/** Miolo ou envelope enviado pela cliente. */
export interface ChosenCustomerFile {
  uploadId: string;
  kind: CustomerFileKind;
  fileName: string;
  contentType: string;
  bytes: number | null;
  /** DPI da imagem no tamanho da capa (só envelope em imagem; null para PDF). */
  dpi: number | null;
}

/** O que a cliente enviou: imagem da capa, miolo (PDF) ou envelope canguru (imagem ou PDF). */
export const CUSTOMER_UPLOAD_KINDS = ["cover", "interior", "envelope"] as const;
export type CustomerUploadKind = (typeof CUSTOMER_UPLOAD_KINDS)[number];
export type CustomerFileKind = Exclude<CustomerUploadKind, "cover">;

export const orders = pgTable(
  "orders",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    /** Número sequencial por loja (#1234). */
    number: integer("number").notNull(),
    status: text("status").$type<OrderStatus>().notNull(),
    customerName: text("customer_name"),
    /** Só dígitos, com DDI. Apagável a pedido da cliente/vendedora (LGPD). */
    customerWhatsapp: text("customer_whatsapp"),
    /** Hash do IP para o limite de pendentes (não guardamos o IP em claro). */
    customerIpHash: text("customer_ip_hash"),
    /** Token secreto da página de acompanhamento /pedido/{token}. */
    trackingToken: text("tracking_token").notNull(),
    totalCents: integer("total_cents").notNull(),
    /** 1 por item (configuração única), independente da quantidade. */
    creditsRequired: integer("credits_required").notNull(),
    hasLowResWarning: boolean("has_low_res_warning").notNull().default(false),
    /** PDF do pedido inteiro; apagado ao marcar como entregue. */
    pdfKey: text("pdf_key"),
    pdfGeneratedAt: timestamp("pdf_generated_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Prazo para aprovação (7 dias) enquanto pendente. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** Quando a vendedora foi avisada de que o pedido está perto de expirar (evita aviso repetido). */
    expiryWarnedAt: timestamp("expiry_warned_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("orders_store_number_key").on(t.storeId, t.number),
    uniqueIndex("orders_tracking_token_key").on(t.trackingToken),
    index("orders_store_status_idx").on(t.storeId, t.status, t.submittedAt),
    index("orders_customer_whatsapp_idx").on(t.storeId, t.customerWhatsapp),
    tenantPolicy(),
  ],
).enableRLS();

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    productId: uuid("product_id"),
    productSizeId: uuid("product_size_id"),
    /** Origem: modelo pronto ou "faça você mesmo". */
    designId: uuid("design_id"),
    mode: text("mode", { enum: ["ready_design", "diy"] }).notNull(),
    // Cópias do momento do pedido (o catálogo pode mudar):
    productName: text("product_name").notNull(),
    sizeLabel: text("size_label").notNull(),
    printSpec: jsonb("print_spec").$type<PrintSpec>().notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    quantity: integer("quantity").notNull().default(1),
    design: jsonb("design").$type<CoverDesign>().notNull(),
    options: jsonb("options").$type<ChosenOption[]>().notNull().default([]),
    /** DPI efetivo da imagem de fundo no tamanho final (null para cor sólida). */
    effectiveDpi: integer("effective_dpi"),
    lowRes: boolean("low_res").notNull().default(false),
    /** Miniatura leve (~20 KB) mantida no histórico mesmo após a entrega. */
    thumbKey: text("thumb_key"),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), tenantPolicy()],
).enableRLS();

/** Histórico de correções feitas pela vendedora. */
export const orderItemVersions = pgTable(
  "order_item_versions",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    design: jsonb("design").$type<CoverDesign>().notNull(),
    options: jsonb("options").$type<ChosenOption[]>().notNull(),
    editedBy: text("edited_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("order_item_versions_key").on(t.orderItemId, t.version),
    tenantPolicy(),
  ],
).enableRLS();

/** Linha do tempo de status do pedido. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: text("from_status").$type<OrderStatus>(),
    toStatus: text("to_status").$type<OrderStatus>().notNull(),
    actor: text("actor").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId), tenantPolicy()],
).enableRLS();

/** Arquivos enviados pela cliente ("faça você mesmo": capa, miolo, envelope). Apagadas na entrega/fim do pedido; rascunhos em 7 dias. */
export const customerUploads = pgTable(
  "customer_uploads",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    kind: text("kind", { enum: CUSTOMER_UPLOAD_KINDS })
      .notNull()
      .default("cover"),
    /** Nome do arquivo como a cliente enviou (a vendedora baixa com esse nome). */
    fileName: text("file_name"),
    contentType: text("content_type"),
    bytes: integer("bytes"),
    originalKey: text("original_key").notNull(),
    webKey: text("web_key"),
    pixelWidth: integer("pixel_width"),
    pixelHeight: integer("pixel_height"),
    status: text("status", {
      enum: ["uploading", "processing", "ready", "failed"],
    })
      .notNull()
      .default("uploading"),
    rightsConfirmed: boolean("rights_confirmed").notNull(),
    orderId: uuid("order_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("customer_uploads_expiry_idx").on(t.expiresAt), tenantPolicy()],
).enableRLS();
