// Adaptador da página de acompanhamento: transforma o retorno de getOrderByTrackingToken na visão da cliente.
// INTEGRAÇÃO: se o módulo de pedidos devolver outro formato, ajustar só este arquivo.
import "server-only";
import type { OrderStatus } from "@capaki/domain";
import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import type { FontOption, ImageRef } from "@/components/editor/contract";
import { listFontsForStore } from "@/lib/fonts";
import { mediaUrl } from "@/lib/media";
import { imageIdsOf, refreshCartDisplays } from "./cart-server";
import { isUuid, resolveImages } from "./catalog";
import {
  CUSTOMER_STATUS_HINTS,
  CUSTOMER_STATUS_LABELS,
  customerCanCancel,
  type TimelineStep,
  timelineFor,
} from "./order-status";
import {
  getOrderByTrackingToken,
  orderToCartItems,
  type TrackedOrder,
} from "./orders-api";
import { publicStoreById } from "./store";
import type { CartEntry, PublicStore } from "./types";

export interface TrackingItemView {
  id: string;
  productName: string;
  sizeLabel: string;
  quantity: number;
  unitPriceCents: number;
  options: {
    groupName: string;
    optionName: string;
    colorHex?: string | null;
  }[];
  thumbUrl: string | null;
  design: CoverDesign;
  spec: PrintSpec;
  images: Record<string, ImageRef>;
}

export interface TrackingView {
  token: string;
  orderNumber: number;
  status: OrderStatus;
  statusLabel: string;
  statusHint: string;
  submittedAt: string;
  totalCents: number;
  canCancel: boolean;
  ended: boolean;
  timeline: (TimelineStep & { at: string | null })[];
  items: TrackingItemView[];
  fonts: FontOption[];
  store: PublicStore;
}

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

async function fetchOrder(token: string): Promise<TrackedOrder | null> {
  if (!TOKEN_RE.test(token)) return null;
  return getOrderByTrackingToken(token);
}

export async function loadTracking(
  token: string,
): Promise<TrackingView | null> {
  const t = await fetchOrder(token);
  if (!t) return null;
  const store = await publicStoreById(t.order.storeId);
  if (!store) return null;
  const ids = imageIdsOf(t.items);
  const [images, fonts, thumbs] = await Promise.all([
    resolveImages(t.order.storeId, ids.artIds, ids.uploadIds),
    listFontsForStore(t.order.storeId),
    Promise.all(
      t.items.map((it) => (it.thumbKey ? mediaUrl(it.thumbKey) : null)),
    ),
  ]);
  const status = t.order.status;
  const { steps, ended } = timelineFor(status);
  const firstAt = (s: OrderStatus[]) =>
    t.events.find((e) => s.includes(e.toStatus))?.createdAt.toISOString() ??
    null;
  const stepAt: Record<TimelineStep["key"], string | null> = {
    sent: t.order.submittedAt.toISOString(),
    awaiting_approval: firstAt(["awaiting_approval", "awaiting_credits"]),
    approved: firstAt(["approved"]),
    in_production: firstAt(["in_production"]),
    delivered: firstAt(["delivered"]),
  };
  return {
    token,
    orderNumber: t.order.number,
    status,
    statusLabel: CUSTOMER_STATUS_LABELS[status],
    statusHint: CUSTOMER_STATUS_HINTS[status],
    submittedAt: t.order.submittedAt.toISOString(),
    totalCents: t.order.totalCents,
    canCancel: customerCanCancel(status),
    ended,
    timeline: steps.map((s) => ({
      ...s,
      at: s.state === "upcoming" ? null : stepAt[s.key],
    })),
    items: [...t.items]
      .sort((a, b) => a.position - b.position)
      .map((it, i) => {
        const own = imageIdsOf([it]);
        return {
          id: it.id,
          productName: it.productName,
          sizeLabel: it.sizeLabel,
          quantity: it.quantity,
          unitPriceCents: it.unitPriceCents,
          options: it.options.map((o) => ({
            groupName: o.groupName,
            optionName: o.optionName,
            colorHex: o.colorHex,
          })),
          thumbUrl: thumbs[i] ?? null,
          design: it.design,
          spec: it.printSpec,
          images: Object.fromEntries(
            [...own.artIds, ...own.uploadIds].flatMap((id) =>
              images[id] ? [[id, images[id]]] : [],
            ),
          ),
        };
      }),
    fonts,
    store,
  };
}

/** Itens do pedido prontos para voltar ao carrinho ("Cancelar e corrigir"). */
export async function orderCartEntries(t: TrackedOrder): Promise<CartEntry[]> {
  const items = orderToCartItems(t).filter((i) => isUuid(i.productId));
  const displays = await refreshCartDisplays(t.order.storeId, items);
  const now = Date.now();
  return items.flatMap((item, i): CartEntry[] => {
    const d = displays[i];
    if (d) return [{ item, addedAt: now, display: d }];
    // Produto/tamanho saiu do catálogo: volta como indisponível, com a cópia do pedido.
    const snap = t.items.find(
      (x) =>
        x.productId === item.productId &&
        x.productSizeId === item.productSizeId &&
        x.quantity === item.quantity,
    );
    if (!snap) return [];
    return [
      {
        item,
        addedAt: now,
        display: {
          productName: snap.productName,
          sizeLabel: snap.sizeLabel,
          unitPriceCents: snap.unitPriceCents,
          spec: snap.printSpec,
          images: {},
          options: snap.options.map((o) => ({
            groupName: o.groupName,
            optionName: o.optionName,
            colorHex: o.colorHex,
          })),
          unavailable: true,
        },
      },
    ];
  });
}

export { fetchOrder };
