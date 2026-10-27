// Página de acompanhamento /pedido/{token} (§4.7). Sem login: o token secreto é a credencial.
import "server-only";
import { randomUUID } from "node:crypto";
import { schema, withStore } from "@capaki/db";
import type { ChosenOption } from "@capaki/db/schema";
import {
  CUSTOMER_STATUS_LABELS,
  customerCanCancel,
  type OrderStatus,
  sellerOrderMessage,
  whatsappLink,
} from "@capaki/domain";
import {
  cancelOrderByToken,
  findOrderRefByToken,
  isOrdersError,
  trackingUrl,
} from "@capaki/orders";
import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import { signedGetUrl } from "@capaki/storage";
import { asc, eq } from "drizzle-orm";
import { APP_URL } from "@/lib/brand";
import type { CartItem } from "./contract";

const { orders, orderItems, orderEvents, stores } = schema;

export interface TrackedOrderItem {
  id: string;
  productId: string | null;
  productSizeId: string | null;
  designId: string | null;
  mode: "ready_design" | "diy";
  productName: string;
  sizeLabel: string;
  quantity: number;
  unitPriceCents: number;
  options: ChosenOption[];
  design: CoverDesign;
  /** Gabarito gravado no pedido (para a prévia). */
  printSpec: PrintSpec;
  /** Miniatura leve (URL assinada, 1 h) ou null enquanto é gerada. */
  thumbUrl: string | null;
}

export interface TrackedOrder {
  storeId: string;
  number: number;
  status: OrderStatus;
  statusLabel: string;
  customerName: string | null;
  totalCents: number;
  submittedAt: Date;
  /** "Cancelar e corrigir" disponível (só enquanto pendente). */
  canCancel: boolean;
  trackingUrl: string;
  store: { name: string; slug: string; whatsapp: string };
  /** wa.me para a vendedora com a mensagem do pedido. */
  sellerWhatsappLink: string;
  items: TrackedOrderItem[];
  timeline: { status: OrderStatus; label: string; at: Date }[];
}

export async function getOrderByTrackingToken(
  token: string,
): Promise<TrackedOrder | null> {
  const ref = await findOrderRefByToken(token);
  if (!ref) return null;
  return withStore(ref.storeId, async (tx) => {
    const [row] = await tx
      .select({ order: orders, store: stores })
      .from(orders)
      .innerJoin(stores, eq(stores.id, orders.storeId))
      .where(eq(orders.id, ref.id));
    if (!row) return null;
    const { order, store } = row;
    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.position));
    const events = await tx
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(asc(orderEvents.createdAt));
    const url = trackingUrl(APP_URL, order.trackingToken);
    return {
      storeId: order.storeId,
      number: order.number,
      status: order.status,
      statusLabel: CUSTOMER_STATUS_LABELS[order.status],
      customerName: order.customerName,
      totalCents: order.totalCents,
      submittedAt: order.submittedAt,
      canCancel: customerCanCancel(order.status),
      trackingUrl: url,
      store: { name: store.name, slug: store.slug, whatsapp: store.whatsapp },
      sellerWhatsappLink: whatsappLink(
        store.whatsapp,
        sellerOrderMessage({
          orderNumber: order.number,
          items,
          totalCents: order.totalCents,
          trackingUrl: url,
        }),
      ),
      items: await Promise.all(
        items.map(async (i) => ({
          id: i.id,
          productId: i.productId,
          productSizeId: i.productSizeId,
          designId: i.designId,
          mode: i.mode,
          productName: i.productName,
          sizeLabel: i.sizeLabel,
          quantity: i.quantity,
          unitPriceCents: i.unitPriceCents,
          options: i.options,
          design: i.design,
          printSpec: i.printSpec,
          thumbUrl: i.thumbKey ? await signedGetUrl(i.thumbKey) : null,
        })),
      ),
      // Só mudanças de status: anotações (de = para, ex.: dados apagados) são da vendedora.
      timeline: events
        .filter((e) => e.fromStatus !== e.toStatus)
        .map((e) => ({
          status: e.toStatus,
          label: CUSTOMER_STATUS_LABELS[e.toStatus],
          at: e.createdAt,
        })),
    };
  });
}

export type CancelOrderResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_cancellable"; message: string };

/**
 * "Cancelar e corrigir": só enquanto aguardando aprovação/créditos. Devolve a reserva; as imagens
 * da cliente voltam a ser de rascunho (7 dias) para o rascunho reaberto continuar funcionando.
 */
export async function cancelOrderByCustomer(
  token: string,
): Promise<CancelOrderResult> {
  try {
    await cancelOrderByToken(token);
    return { ok: true };
  } catch (err) {
    if (isOrdersError(err)) {
      if (err.code === "not_found")
        return { ok: false, error: "not_found", message: err.message };
      return {
        ok: false,
        error: "not_cancellable",
        message:
          "Este pedido já foi aprovado pela vendedora. Fale com ela pelo WhatsApp para mudar algo.",
      };
    }
    throw err;
  }
}

/** Reabre o pedido como carrinho (botão "Cancelar e corrigir"). Itens com produto apagado ficam de fora. */
export function orderToCartItems(
  order: Pick<TrackedOrder, "items">,
): CartItem[] {
  return order.items.flatMap((item) => {
    if (!item.productId || !item.productSizeId) return [];
    return [
      {
        localId: randomUUID(),
        productId: item.productId,
        productSizeId: item.productSizeId,
        mode: item.mode,
        ...(item.designId ? { designId: item.designId } : {}),
        design: item.design,
        optionIds: Object.fromEntries(
          item.options.map((o) => [o.groupId, o.optionId]),
        ),
        quantity: item.quantity,
      },
    ];
  });
}
