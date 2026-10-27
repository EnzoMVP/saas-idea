// Operações completas (transação + tarefas depois do commit) usadas pelo painel, pela página de
// acompanhamento e pelo worker.

import { getSystemDb, schema, type Tx, withStore } from "@capaki/db";
import {
  isPendingStatus,
  isPrintableStatus,
  type OrderStatus,
} from "@capaki/domain";
import { and, asc, eq, max } from "drizzle-orm";
import { cartItemSchema, ItemError, loadCatalog, resolveItem } from "./catalog";
import { OrdersError } from "./errors";
import { dispatchJobs, job, type QueuedJob } from "./jobs";
import {
  type OrderRow,
  type TransitionResult,
  transitionOrder,
} from "./transitions";

const { orders, orderItems, orderItemVersions } = schema;

export type SellerTargetStatus = Extract<
  OrderStatus,
  "approved" | "rejected" | "in_production" | "delivered"
>;

/** Vendedora muda o status (aprovar, recusar, em produção, entregue). */
export async function changeOrderStatus(input: {
  storeId: string;
  orderId: string;
  to: SellerTargetStatus;
  actorUserId: string;
  note?: string | null;
}): Promise<TransitionResult> {
  const res = await withStore(input.storeId, (tx) =>
    transitionOrder(tx, {
      storeId: input.storeId,
      orderId: input.orderId,
      to: input.to,
      actor: "seller",
      actorId: input.actorUserId,
      note: input.note?.trim() || null,
    }),
  );
  await dispatchJobs(res.jobs);
  return res;
}

/** Localiza a loja de um pedido pelo token secreto (conexão de sistema: a cliente não tem loja). */
export async function findOrderRefByToken(
  token: string,
): Promise<{ id: string; storeId: string } | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const [row] = await getSystemDb()
    .select({ id: orders.id, storeId: orders.storeId })
    .from(orders)
    .where(eq(orders.trackingToken, token));
  return row ?? null;
}

/** "Cancelar e corrigir" (§4.7): só enquanto pendente; devolve a reserva. */
export async function cancelOrderByToken(
  token: string,
): Promise<TransitionResult> {
  const ref = await findOrderRefByToken(token);
  if (!ref) throw new OrdersError("not_found", "Pedido não encontrado.");
  const res = await withStore(ref.storeId, (tx) =>
    transitionOrder(tx, {
      storeId: ref.storeId,
      orderId: ref.id,
      to: "cancelled",
      actor: "customer",
      actorId: "customer",
    }),
  );
  await dispatchJobs(res.jobs);
  return res;
}

/** Pede (de novo) o PDF de um pedido aprovado — também usado depois da entrega, se der. */
export async function requestPdfRender(
  storeId: string,
  orderId: string,
): Promise<void> {
  await withStore(storeId, async (tx) => {
    const [order] = await tx
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, orderId));
    if (!order) throw new OrdersError("not_found", "Pedido não encontrado.");
    if (!isPrintableStatus(order.status))
      throw new OrdersError(
        "invalid_transition",
        "O PDF só é gerado depois de aprovar o pedido.",
      );
  });
  await dispatchJobs([job("order.render-pdf", { storeId, orderId })]);
}

async function lockItem(
  tx: Tx,
  storeId: string,
  orderId: string,
  itemId: string,
) {
  const [order] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
    .for("update");
  if (!order) throw new OrdersError("not_found", "Pedido não encontrado.");
  const [item] = await tx
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)))
    .for("update");
  if (!item) throw new OrdersError("not_found", "Item não encontrado.");
  return { order, item };
}

export interface EditItemInput {
  storeId: string;
  orderId: string;
  itemId: string;
  design: unknown;
  /** groupId → optionId. Ausente = mantém as opções atuais. */
  optionIds?: Record<string, string>;
  actorUserId: string;
}

/**
 * Correção pela vendedora (§5.3): de graça, quantas vezes quiser, antes ou depois de aprovar.
 * Grava uma nova versão no histórico e refaz miniatura (e PDF, se aprovado).
 */
export async function editOrderItem(
  input: EditItemInput,
): Promise<{ order: OrderRow; version: number }> {
  const { result, jobs } = await withStore(input.storeId, async (tx) => {
    const { order, item } = await lockItem(
      tx,
      input.storeId,
      input.orderId,
      input.itemId,
    );
    if (
      !isPendingStatus(order.status) &&
      !["approved", "in_production"].includes(order.status)
    )
      throw new OrdersError(
        "not_editable",
        "Este pedido já foi encerrado e não pode mais ser editado.",
      );
    if (!item.productId || !item.productSizeId)
      throw new OrdersError(
        "not_editable",
        "O produto deste item foi apagado; não dá para editar.",
      );
    const cart = cartItemSchema.safeParse({
      productId: item.productId,
      productSizeId: item.productSizeId,
      mode: item.mode,
      designId: item.designId ?? undefined,
      design: input.design,
      optionIds:
        input.optionIds ??
        Object.fromEntries(item.options.map((o) => [o.groupId, o.optionId])),
      quantity: item.quantity,
    });
    if (!cart.success)
      throw new OrdersError(
        "invalid_input",
        "A capa editada tem dados inválidos.",
      );
    // A vendedora pode trocar o fundo: o item deixa de ser do modelo pronto se a capa mudar.
    const data = cart.data;
    if (
      data.mode === "ready_design" &&
      (data.design.background.kind !== "art" ||
        item.design.background.kind !== "art" ||
        data.design.background.artId !== item.design.background.artId)
    ) {
      data.mode = "diy";
      data.designId = undefined;
    }
    const catalog = await loadCatalog(tx, input.storeId, [data]);
    let resolved: ReturnType<typeof resolveItem>;
    try {
      resolved = resolveItem(catalog, data, {
        orderId: order.id,
        editing: { printSpec: item.printSpec },
      });
    } catch (err) {
      if (err instanceof ItemError)
        throw new OrdersError(err.code, err.message);
      throw err;
    }

    const [existing] = await tx
      .select({ v: max(orderItemVersions.version) })
      .from(orderItemVersions)
      .where(eq(orderItemVersions.orderItemId, item.id));
    if (existing?.v === null || existing?.v === undefined) {
      // Primeira correção: guarda o original da cliente no histórico.
      await tx.insert(orderItemVersions).values({
        storeId: input.storeId,
        orderItemId: item.id,
        version: item.version,
        design: item.design,
        options: item.options,
        editedBy: "customer",
      });
    }
    const version = item.version + 1;
    await tx.insert(orderItemVersions).values({
      storeId: input.storeId,
      orderItemId: item.id,
      version,
      design: resolved.design,
      options: resolved.options,
      editedBy: input.actorUserId,
    });
    await tx
      .update(orderItems)
      .set({
        design: resolved.design,
        options: resolved.options,
        mode: resolved.mode,
        designId: resolved.designId,
        effectiveDpi: resolved.effectiveDpi,
        lowRes: resolved.lowRes,
        version,
      })
      .where(eq(orderItems.id, item.id));
    const all = await tx
      .select({ lowRes: orderItems.lowRes })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.position));
    const [updated] = await tx
      .update(orders)
      .set({ hasLowResWarning: all.some((i) => i.lowRes) })
      .where(eq(orders.id, order.id))
      .returning();
    const jobs: QueuedJob[] = [
      job("order-item.thumbnail", {
        storeId: input.storeId,
        orderItemId: item.id,
      }),
    ];
    if (isPrintableStatus(order.status))
      jobs.push(
        job("order.render-pdf", { storeId: input.storeId, orderId: order.id }),
      );
    return { result: { order: updated ?? order, version }, jobs };
  });
  await dispatchJobs(jobs);
  return result;
}
