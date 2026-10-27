// Mudanças de status do pedido com os efeitos em créditos, prazos e arquivos (§5.2, §7).
// Ordem de travas sempre: loja → pedido(s). Assim duas operações concorrentes nunca se travam.

import { schema, type Tx } from "@capaki/db";
import {
  addDays,
  availableCredits,
  canTransition,
  DRAFT_UPLOAD_TTL_DAYS,
  isExpired,
  ORDER_STATUS_LABELS,
  type OrderActor,
  type OrderStatus,
  pendingExpiresAt,
  pickHeldOrdersToPromote,
} from "@capaki/domain";
import { and, asc, eq, gt, isNull, or } from "drizzle-orm";
import { OrdersError } from "./errors";
import { job, type QueuedJob } from "./jobs";
import {
  consumeCredits,
  lockStore,
  releaseCredits,
  reserveCredits,
} from "./ledger";

const { orders, orderEvents, customerUploads } = schema;

export type OrderRow = typeof orders.$inferSelect;

export interface TransitionInput {
  storeId: string;
  orderId: string;
  to: OrderStatus;
  actor: OrderActor;
  /** Gravado no extrato e na linha do tempo: id da vendedora, "customer" ou "system". */
  actorId: string;
  note?: string | null;
  now?: Date;
}

export interface TransitionResult {
  order: OrderRow;
  from: OrderStatus;
  jobs: QueuedJob[];
}

export async function insertOrderEvent(
  tx: Tx,
  input: {
    storeId: string;
    orderId: string;
    from: OrderStatus | null;
    to: OrderStatus;
    actor: string;
    note?: string | null;
  },
): Promise<void> {
  await tx.insert(orderEvents).values({
    storeId: input.storeId,
    orderId: input.orderId,
    fromStatus: input.from,
    toStatus: input.to,
    actor: input.actor,
    note: input.note ?? null,
  });
}

async function lockOrder(
  tx: Tx,
  storeId: string,
  orderId: string,
): Promise<OrderRow> {
  const [order] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
    .for("update");
  if (!order) throw new OrdersError("not_found", "Pedido não encontrado.");
  return order;
}

/** Aplica uma mudança de status e todos os efeitos dela, dentro da transação `tx`. */
export async function transitionOrder(
  tx: Tx,
  input: TransitionInput,
): Promise<TransitionResult> {
  const now = input.now ?? new Date();
  await lockStore(tx, input.storeId);
  const order = await lockOrder(tx, input.storeId, input.orderId);
  const from = order.status;
  const { to } = input;

  if (!canTransition(from, to, input.actor)) {
    if (from === "awaiting_credits" && to === "approved")
      throw new OrdersError(
        "awaiting_credits",
        "Este pedido está em espera por falta de créditos. Compre créditos para liberar.",
      );
    throw new OrdersError(
      "invalid_transition",
      `Não é possível mudar de "${ORDER_STATUS_LABELS[from]}" para "${ORDER_STATUS_LABELS[to]}".`,
    );
  }

  if (to === "expired" && !isExpired(order.expiresAt, now))
    throw new OrdersError(
      "invalid_transition",
      "O pedido ainda está no prazo.",
    );

  const jobs: QueuedJob[] = [];
  const patch: Partial<typeof orders.$inferInsert> = {
    status: to,
    statusChangedAt: now,
  };
  let releasedCredits = false;

  switch (to) {
    case "awaiting_approval": {
      const moved = await reserveCredits(
        tx,
        input.storeId,
        order.id,
        order.creditsRequired,
        input.actorId,
      );
      if (moved.lowBalanceAlert)
        jobs.push(
          job("notify.seller", { storeId: input.storeId, kind: "low_balance" }),
        );
      patch.expiresAt = pendingExpiresAt(now);
      patch.expiryWarnedAt = null;
      jobs.push(
        job("notify.seller", {
          storeId: input.storeId,
          kind: "order_new",
          orderId: order.id,
        }),
      );
      break;
    }
    case "approved": {
      const moved = await consumeCredits(
        tx,
        input.storeId,
        order.id,
        order.creditsRequired,
        input.actorId,
      );
      if (moved.lowBalanceAlert)
        jobs.push(
          job("notify.seller", { storeId: input.storeId, kind: "low_balance" }),
        );
      patch.approvedAt = now;
      patch.expiresAt = null;
      jobs.push(
        job("order.render-pdf", { storeId: input.storeId, orderId: order.id }),
      );
      break;
    }
    case "rejected":
    case "cancelled":
    case "expired": {
      if (from === "awaiting_approval") {
        await releaseCredits(
          tx,
          input.storeId,
          order.id,
          order.creditsRequired,
          input.actorId,
        );
        releasedCredits = true;
      }
      patch.expiresAt = null;
      if (to === "cancelled") {
        // "Cancelar e corrigir" reabre o rascunho: as imagens da cliente voltam a ser de rascunho
        // (apagadas em 7 dias pela limpeza, §7) em vez de sumirem na hora.
        await tx
          .update(customerUploads)
          .set({
            orderId: null,
            expiresAt: addDays(now, DRAFT_UPLOAD_TTL_DAYS),
          })
          .where(
            and(
              eq(customerUploads.storeId, input.storeId),
              eq(customerUploads.orderId, order.id),
            ),
          );
      } else {
        jobs.push(
          job("order.purge-files", {
            storeId: input.storeId,
            orderId: order.id,
          }),
        );
      }
      break;
    }
    case "in_production":
      break;
    case "delivered":
      patch.deliveredAt = now;
      jobs.push(
        job("order.purge-files", { storeId: input.storeId, orderId: order.id }),
      );
      break;
  }

  const [updated] = await tx
    .update(orders)
    .set(patch)
    .where(eq(orders.id, order.id))
    .returning();
  if (!updated) throw new Error("falha ao atualizar o pedido");
  await insertOrderEvent(tx, {
    storeId: input.storeId,
    orderId: order.id,
    from,
    to,
    actor: input.actorId,
    note: input.note,
  });

  // Créditos devolvidos vão para a fila de espera, por ordem de chegada.
  if (releasedCredits) {
    const promoted = await promoteHeldOrders(tx, input.storeId, now);
    jobs.push(...promoted.jobs);
  }
  return { order: updated, from, jobs };
}

export interface PromoteResult {
  promotedOrderIds: string[];
  jobs: QueuedJob[];
}

/**
 * Recarga (ou créditos devolvidos): pedidos "aguardando créditos" recebem reserva por ordem de
 * chegada e vão para "aguardando aprovação" com prazo de 7 dias renovado (§5.2).
 */
export async function promoteHeldOrders(
  tx: Tx,
  storeId: string,
  now: Date = new Date(),
): Promise<PromoteResult> {
  const store = await lockStore(tx, storeId);
  const held = await tx
    .select({ id: orders.id, creditsRequired: orders.creditsRequired })
    .from(orders)
    .where(
      and(
        eq(orders.storeId, storeId),
        eq(orders.status, "awaiting_credits"),
        // Pedido em espera que já venceu o prazo expira; não é ressuscitado.
        or(isNull(orders.expiresAt), gt(orders.expiresAt, now)),
      ),
    )
    .orderBy(asc(orders.submittedAt), asc(orders.number))
    .for("update");
  const picked = pickHeldOrdersToPromote(availableCredits(store), held);
  const jobs: QueuedJob[] = [];
  for (const o of picked) {
    const res = await transitionOrder(tx, {
      storeId,
      orderId: o.id,
      to: "awaiting_approval",
      actor: "system",
      actorId: "system",
      note: "Créditos disponíveis: pedido liberado da fila de espera",
      now,
    });
    jobs.push(...res.jobs);
  }
  return { promotedOrderIds: picked.map((o) => o.id), jobs };
}
