// "Meus pedidos" (§4.7): status atual dos pedidos que a cliente guardou no aparelho.
// Sem login: só devolve pedidos cujos tokens secretos a cliente já tem E que são desta loja.
// Nunca lista pedidos sem o token (nem por telefone, nem por número).
import "server-only";
import { schema, withStore } from "@capaki/db";
import type { OrderStatus } from "@capaki/domain";
import { signedGetUrl } from "@capaki/storage";
import { and, asc, eq, inArray } from "drizzle-orm";
import { sanitizeTokens } from "@/lib/storefront/my-orders";
import {
  CUSTOMER_STATUS_HINTS,
  CUSTOMER_STATUS_LABELS,
} from "@/lib/storefront/order-status";

const { orders, orderItems } = schema;

export interface CustomerOrderSummary {
  token: string;
  number: number;
  status: OrderStatus;
  statusLabel: string;
  statusHint: string;
  submittedAt: string;
  totalCents: number;
  /** Ex.: ["Agenda 2026 (A5) × 2"], na ordem do pedido. */
  items: { productName: string; sizeLabel: string; quantity: number }[];
  /** Miniatura do primeiro item (URL assinada, 1 h) ou null. */
  thumbUrl: string | null;
}

/**
 * Resumo dos pedidos da loja `storeId` cujos tokens estão em `rawTokens`. Tokens inválidos, de outra
 * loja ou de pedidos apagados simplesmente não voltam (a cliente vê "não encontrado").
 */
export async function getCustomerOrderSummaries(
  storeId: string,
  rawTokens: unknown,
): Promise<CustomerOrderSummary[]> {
  const tokens = sanitizeTokens(rawTokens);
  if (tokens.length === 0) return [];
  const { rows, items } = await withStore(storeId, async (tx) => {
    const rows = await tx
      .select({
        id: orders.id,
        token: orders.trackingToken,
        number: orders.number,
        status: orders.status,
        submittedAt: orders.submittedAt,
        totalCents: orders.totalCents,
      })
      .from(orders)
      .where(
        and(eq(orders.storeId, storeId), inArray(orders.trackingToken, tokens)),
      );
    const items = rows.length
      ? await tx
          .select({
            orderId: orderItems.orderId,
            productName: orderItems.productName,
            sizeLabel: orderItems.sizeLabel,
            quantity: orderItems.quantity,
            thumbKey: orderItems.thumbKey,
          })
          .from(orderItems)
          .where(
            and(
              eq(orderItems.storeId, storeId),
              inArray(
                orderItems.orderId,
                rows.map((r) => r.id),
              ),
            ),
          )
          .orderBy(asc(orderItems.orderId), asc(orderItems.position))
      : [];
    return { rows, items };
  });
  return Promise.all(
    rows.map(async (r) => {
      const own = items.filter((i) => i.orderId === r.id);
      const thumbKey = own.find((i) => i.thumbKey)?.thumbKey ?? null;
      return {
        token: r.token,
        number: r.number,
        status: r.status,
        statusLabel: CUSTOMER_STATUS_LABELS[r.status],
        statusHint: CUSTOMER_STATUS_HINTS[r.status],
        submittedAt: r.submittedAt.toISOString(),
        totalCents: r.totalCents,
        items: own.map((i) => ({
          productName: i.productName,
          sizeLabel: i.sizeLabel,
          quantity: i.quantity,
        })),
        thumbUrl: thumbKey
          ? await signedGetUrl(thumbKey).catch(() => null)
          : null,
      };
    }),
  );
}
