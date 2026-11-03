// Pedidos novos desde a última visita da vendedora (§6.9). Sempre via withStore (RLS).
import "server-only";
import { schema, withStore } from "@capaki/db";
import { type OrderStatus, PENDING_STATUSES } from "@capaki/domain";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import type { Store } from "@/lib/auth/session";
import { NEW_ORDERS_NOTICE_LIMIT, nextOrdersSeenAt } from "./new-orders";

const { orders, stores } = schema;

export interface NewOrderRow {
  id: string;
  number: number;
  status: OrderStatus;
  customerName: string | null;
  submittedAt: Date;
}

export interface NewOrders {
  count: number;
  /** Os mais recentes primeiro, no máximo NEW_ORDERS_NOTICE_LIMIT. */
  recent: NewOrderRow[];
}

/**
 * Pedidos enviados depois de `stores.ordersSeenAt` que ainda esperam a vendedora (aguardando aprovação ou em
 * espera por crédito). Os que ela já aprovou/recusou pelo detalhe saem sozinhos do aviso.
 */
export async function getNewOrders(store: Store): Promise<NewOrders> {
  return withStore(store.id, async (tx) => {
    const where = and(
      eq(orders.storeId, store.id),
      gt(orders.submittedAt, store.ordersSeenAt),
      inArray(orders.status, [...PENDING_STATUSES]),
    );
    const [total] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(where);
    const count = total?.n ?? 0;
    if (count === 0) return { count, recent: [] };
    const recent = await tx
      .select({
        id: orders.id,
        number: orders.number,
        status: orders.status,
        customerName: orders.customerName,
        submittedAt: orders.submittedAt,
      })
      .from(orders)
      .where(where)
      .orderBy(desc(orders.submittedAt))
      .limit(NEW_ORDERS_NOTICE_LIMIT);
    return { count, recent };
  });
}

/** Marca como vistos os pedidos enviados até `seenAtIso` (momento em que a tela foi montada). */
export async function markOrdersSeen(
  store: Store,
  seenAtIso: string | null,
): Promise<void> {
  const seen = nextOrdersSeenAt(store.ordersSeenAt, seenAtIso, new Date());
  if (seen.getTime() === store.ordersSeenAt.getTime()) return;
  await withStore(store.id, (tx) =>
    tx
      .update(stores)
      // GREATEST: duas abas não fazem o "visto" voltar atrás.
      .set({
        ordersSeenAt: sql`greatest(${stores.ordersSeenAt}, ${seen.toISOString()}::timestamptz)`,
      })
      .where(eq(stores.id, store.id)),
  );
}
