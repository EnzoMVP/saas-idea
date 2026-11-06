// Leituras do painel de pedidos da vendedora (sempre no contexto da loja: RLS).
import "server-only";
import { schema, withStore } from "@capaki/db";
import type { ChosenOption } from "@capaki/db/schema";
import {
  customerStatusMessage,
  isPrintableStatus,
  ORDER_STATUS_LABELS,
  ORDER_TABS,
  type OrderStatus,
  type OrderTabKey,
  orderTabFor,
  whatsappLink,
} from "@capaki/domain";
import { canRenderWithoutCustomerUploads, trackingUrl } from "@capaki/orders";
import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import { keys, objectExists, signedGetUrl } from "@capaki/storage";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { APP_URL } from "@/lib/brand";
import { customerContactLink } from "@/lib/whatsapp";

const { orders, orderItems, orderEvents, orderItemVersions, customerUploads } =
  schema;

export interface OrderListRow {
  id: string;
  number: number;
  status: OrderStatus;
  customerName: string | null;
  totalCents: number;
  submittedAt: Date;
  hasLowResWarning: boolean;
  itemCount: number;
  quantity: number;
  thumbs: { id: string; url: string | null }[];
}

export type TabCounts = Record<OrderTabKey, number>;

export async function getTabCounts(storeId: string): Promise<TabCounts> {
  return withStore(storeId, async (tx) => {
    const rows = await tx
      .select({ status: orders.status, n: sql<number>`count(*)::int` })
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .groupBy(orders.status);
    const counts = Object.fromEntries(
      ORDER_TABS.map((t) => [t.key, 0]),
    ) as TabCounts;
    for (const r of rows) counts[orderTabFor(r.status)] += r.n;
    return counts;
  });
}

export async function listOrders(
  storeId: string,
  tab: OrderTabKey,
  limit = 60,
): Promise<OrderListRow[]> {
  const statuses = [...(ORDER_TABS.find((t) => t.key === tab)?.statuses ?? [])];
  return withStore(storeId, async (tx) => {
    const rows = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.storeId, storeId), inArray(orders.status, statuses)))
      // Pendentes: mais antigos primeiro (fila); demais: mais recentes primeiro.
      .orderBy(
        tab === "novos" || tab === "em-espera"
          ? asc(orders.submittedAt)
          : desc(orders.statusChangedAt),
      )
      .limit(limit);
    const ids = rows.map((r) => r.id);
    const items = ids.length
      ? await tx
          .select({
            id: orderItems.id,
            orderId: orderItems.orderId,
            quantity: orderItems.quantity,
            thumbKey: orderItems.thumbKey,
          })
          .from(orderItems)
          .where(inArray(orderItems.orderId, ids))
          .orderBy(asc(orderItems.position))
      : [];
    return Promise.all(
      rows.map(async (o) => {
        const mine = items.filter((i) => i.orderId === o.id);
        return {
          id: o.id,
          number: o.number,
          status: o.status,
          customerName: o.customerName,
          totalCents: o.totalCents,
          submittedAt: o.submittedAt,
          hasLowResWarning: o.hasLowResWarning,
          itemCount: mine.length,
          quantity: mine.reduce((s, i) => s + i.quantity, 0),
          thumbs: await Promise.all(
            mine.slice(0, 3).map(async (i) => ({
              id: i.id,
              url: i.thumbKey ? await signedGetUrl(i.thumbKey) : null,
            })),
          ),
        };
      }),
    );
  });
}

export interface OrderDetailItem {
  id: string;
  position: number;
  productName: string;
  sizeLabel: string;
  quantity: number;
  unitPriceCents: number;
  mode: "ready_design" | "diy";
  printSpec: PrintSpec;
  design: CoverDesign;
  options: ChosenOption[];
  effectiveDpi: number | null;
  lowRes: boolean;
  version: number;
  versions: number;
  thumbUrl: string | null;
  /** Download do PDF deste item (null se ainda não gerado/apagado). */
  pdfAvailable: boolean;
  usesCustomerImage: boolean;
  /** Miolo/envelope enviados pela cliente: uploadIds ainda guardados (os outros já foram apagados). */
  availableFileIds: string[];
}

export interface OrderDetail {
  id: string;
  number: number;
  status: OrderStatus;
  statusLabel: string;
  customerName: string | null;
  customerWhatsapp: string | null;
  totalCents: number;
  creditsRequired: number;
  hasLowResWarning: boolean;
  submittedAt: Date;
  expiresAt: Date | null;
  approvedAt: Date | null;
  deliveredAt: Date | null;
  trackingUrl: string;
  pdfReady: boolean;
  pdfGeneratedAt: Date | null;
  /** Aprovado sem PDF: dá para gerar agora? (falso se as imagens da cliente já foram apagadas) */
  canRenderPdf: boolean;
  /** Link "Avisar cliente" com a mensagem do status atual. */
  notifyCustomerLink: string | null;
  /** Link "Chamar no WhatsApp" com a mensagem pronta (modelo da loja ou padrão, §6.8). */
  chatCustomerLink: string | null;
  items: OrderDetailItem[];
  timeline: {
    id: string;
    status: OrderStatus;
    label: string;
    actor: string;
    note: string | null;
    at: Date;
  }[];
}

export async function getOrderDetail(
  storeId: string,
  storeName: string,
  orderId: string,
  /** Modelo da mensagem do "Chamar no WhatsApp" (`stores.customerContactTemplate`); null = padrão. */
  contactTemplate: string | null = null,
): Promise<OrderDetail | null> {
  return withStore(storeId, async (tx) => {
    const [o] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
    if (!o) return null;
    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, o.id))
      .orderBy(asc(orderItems.position));
    const versionCounts = items.length
      ? await tx
          .select({
            itemId: orderItemVersions.orderItemId,
            n: sql<number>`count(*)::int`,
          })
          .from(orderItemVersions)
          .where(
            inArray(
              orderItemVersions.orderItemId,
              items.map((i) => i.id),
            ),
          )
          .groupBy(orderItemVersions.orderItemId)
      : [];
    // Arquivos da cliente (miolo/envelope) ainda guardados: apagados na entrega (§7).
    const fileIds = items.flatMap((i) =>
      i.options.flatMap((op) =>
        op.customerFile ? [op.customerFile.uploadId] : [],
      ),
    );
    const storedFiles = fileIds.length
      ? await tx
          .select({ id: customerUploads.id })
          .from(customerUploads)
          .where(
            and(
              inArray(customerUploads.id, fileIds),
              eq(customerUploads.orderId, o.id),
            ),
          )
      : [];
    const stored = new Set(storedFiles.map((f) => f.id));
    const events = await tx
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, o.id))
      .orderBy(desc(orderEvents.createdAt));

    const url = trackingUrl(APP_URL, o.trackingToken);
    const printable = isPrintableStatus(o.status);
    const pdfReady = Boolean(o.pdfKey);
    const usesUpload = !canRenderWithoutCustomerUploads(items);
    return {
      id: o.id,
      number: o.number,
      status: o.status,
      statusLabel: ORDER_STATUS_LABELS[o.status],
      customerName: o.customerName,
      customerWhatsapp: o.customerWhatsapp,
      totalCents: o.totalCents,
      creditsRequired: o.creditsRequired,
      hasLowResWarning: o.hasLowResWarning,
      submittedAt: o.submittedAt,
      expiresAt: o.expiresAt,
      approvedAt: o.approvedAt,
      deliveredAt: o.deliveredAt,
      trackingUrl: url,
      pdfReady,
      pdfGeneratedAt: o.pdfGeneratedAt,
      canRenderPdf:
        printable && !pdfReady && (o.status !== "delivered" || !usesUpload),
      notifyCustomerLink: o.customerWhatsapp
        ? whatsappLink(
            o.customerWhatsapp,
            customerStatusMessage(o.status, {
              customerName: o.customerName,
              orderNumber: o.number,
              storeName,
              trackingUrl: url,
              totalCents: o.totalCents,
            }),
          )
        : null,
      chatCustomerLink: o.customerWhatsapp
        ? customerContactLink(o.customerWhatsapp, contactTemplate, {
            customerName: o.customerName,
            storeName,
            orderNumber: o.number,
            trackingUrl: url,
          })
        : null,
      items: await Promise.all(
        items.map(async (i) => ({
          id: i.id,
          position: i.position,
          productName: i.productName,
          sizeLabel: i.sizeLabel,
          quantity: i.quantity,
          unitPriceCents: i.unitPriceCents,
          mode: i.mode,
          printSpec: i.printSpec,
          design: i.design,
          options: i.options,
          effectiveDpi: i.effectiveDpi,
          lowRes: i.lowRes,
          version: i.version,
          versions: versionCounts.find((v) => v.itemId === i.id)?.n ?? 1,
          thumbUrl: i.thumbKey ? await signedGetUrl(i.thumbKey) : null,
          pdfAvailable:
            pdfReady &&
            (await objectExists(
              keys.orderItemPdf(storeId, o.id, i.id, i.version),
            )),
          usesCustomerImage: i.design.background.kind === "upload",
          availableFileIds: i.options.flatMap((op) =>
            op.customerFile && stored.has(op.customerFile.uploadId)
              ? [op.customerFile.uploadId]
              : [],
          ),
        })),
      ),
      timeline: events.map((e) => {
        // Anotação sem mudança de status (ex.: dados da cliente apagados): a nota é o título.
        const annotation = e.fromStatus === e.toStatus && Boolean(e.note);
        return {
          id: e.id,
          status: e.toStatus,
          label: annotation ? (e.note ?? "") : ORDER_STATUS_LABELS[e.toStatus],
          actor: e.actor,
          note: annotation ? null : e.note,
          at: e.createdAt,
        };
      }),
    };
  });
}

/** Chave do PDF para download (pedido inteiro ou item). Null se não existe. */
export async function getPdfKey(
  storeId: string,
  orderId: string,
  itemId?: string,
): Promise<{ key: string; fileName: string } | null> {
  return withStore(storeId, async (tx) => {
    const [o] = await tx
      .select({ number: orders.number, pdfKey: orders.pdfKey })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
    if (!o?.pdfKey) return null;
    if (!itemId) return { key: o.pdfKey, fileName: `pedido-${o.number}.pdf` };
    const [i] = await tx
      .select({
        id: orderItems.id,
        version: orderItems.version,
        position: orderItems.position,
      })
      .from(orderItems)
      .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)));
    if (!i) return null;
    const key = keys.orderItemPdf(storeId, orderId, i.id, i.version);
    if (!(await objectExists(key))) return null;
    return { key, fileName: `pedido-${o.number}-item-${i.position + 1}.pdf` };
  });
}

/**
 * Original do miolo/envelope que a cliente enviou, para a vendedora baixar como veio. Só arquivos
 * escolhidos num item deste pedido e ainda guardados. Null se não existe (ou já foi apagado).
 */
export async function getCustomerFileKey(
  storeId: string,
  orderId: string,
  uploadId: string,
): Promise<{ key: string; fileName: string } | null> {
  return withStore(storeId, async (tx) => {
    const items = await tx
      .select({ options: orderItems.options })
      .from(orderItems)
      .where(
        and(eq(orderItems.orderId, orderId), eq(orderItems.storeId, storeId)),
      );
    const chosen = items
      .flatMap((i) => i.options)
      .find((op) => op.customerFile?.uploadId === uploadId);
    if (!chosen?.customerFile) return null;
    const [up] = await tx
      .select({ key: customerUploads.originalKey })
      .from(customerUploads)
      .where(
        and(
          eq(customerUploads.id, uploadId),
          eq(customerUploads.orderId, orderId),
        ),
      );
    if (!up) return null;
    return { key: up.key, fileName: chosen.customerFile.fileName };
  });
}
