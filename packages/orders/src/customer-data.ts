// Dados pessoais da cliente (§7, LGPD): a vendedora apaga nome e WhatsApp de um pedido, ou de todos
// os pedidos daquele WhatsApp na loja (quando a cliente pede exclusão). O registro do pedido fica
// (itens, opções, textos, total, datas, miniatura); só somem os dados que identificam a cliente.

import { schema, type Tx, withStore } from "@capaki/db";
import {
  CUSTOMER_DATA_ERASED_NOTE,
  isPrintableStatus,
  normalizeWhatsapp,
} from "@capaki/domain";
import { and, eq, isNotNull, or, type SQL } from "drizzle-orm";
import { OrdersError } from "./errors";
import { dispatchJobs, job, type QueuedJob } from "./jobs";
import { insertOrderEvent } from "./transitions";

const { orders } = schema;

export type CustomerDataScope =
  /** Só este pedido. */
  | "order"
  /** Todos os pedidos da loja com o mesmo WhatsApp deste pedido. */
  | "same_whatsapp";

export interface EraseResult {
  /** Pedidos que tinham dados da cliente e foram limpos agora. */
  erasedOrderIds: string[];
  jobs: QueuedJob[];
}

/** Campos apagados: nome, WhatsApp e o hash do IP (também identifica a cliente, indiretamente). */
const ERASED = {
  customerName: null,
  customerWhatsapp: null,
  customerIpHash: null,
} as const;

/** Tem algum dado da cliente para apagar? */
const hasCustomerData = or(
  isNotNull(orders.customerName),
  isNotNull(orders.customerWhatsapp),
  isNotNull(orders.customerIpHash),
);

async function eraseWhere(
  tx: Tx,
  storeId: string,
  where: SQL | undefined,
  actorUserId: string,
): Promise<EraseResult> {
  const erased = await tx
    .update(orders)
    .set(ERASED)
    .where(and(eq(orders.storeId, storeId), where, hasCustomerData))
    .returning({
      id: orders.id,
      status: orders.status,
      pdfKey: orders.pdfKey,
    });
  const jobs: QueuedJob[] = [];
  for (const o of erased) {
    // Linha do tempo: anotação sem mudança de status (from = to). Nunca grava o dado apagado.
    await insertOrderEvent(tx, {
      storeId,
      orderId: o.id,
      from: o.status,
      to: o.status,
      actor: actorUserId,
      note: CUSTOMER_DATA_ERASED_NOTE,
    });
    // O PDF existente tem o nome e o WhatsApp na ficha: refaz sem eles.
    if (o.pdfKey && isPrintableStatus(o.status))
      jobs.push(job("order.render-pdf", { storeId, orderId: o.id }));
  }
  return { erasedOrderIds: erased.map((o) => o.id), jobs };
}

/** Vendedora apaga os dados da cliente de um pedido (ou de todos os pedidos daquele WhatsApp). */
export async function eraseOrderCustomerData(input: {
  storeId: string;
  orderId: string;
  scope: CustomerDataScope;
  actorUserId: string;
}): Promise<EraseResult> {
  const res = await withStore(input.storeId, async (tx) => {
    const [order] = await tx
      .select({ id: orders.id, customerWhatsapp: orders.customerWhatsapp })
      .from(orders)
      .where(
        and(eq(orders.id, input.orderId), eq(orders.storeId, input.storeId)),
      )
      .for("update");
    if (!order) throw new OrdersError("not_found", "Pedido não encontrado.");
    const sameNumber =
      input.scope === "same_whatsapp" && order.customerWhatsapp
        ? eq(orders.customerWhatsapp, order.customerWhatsapp)
        : undefined;
    return eraseWhere(
      tx,
      input.storeId,
      sameNumber
        ? or(eq(orders.id, order.id), sameNumber)
        : eq(orders.id, order.id),
      input.actorUserId,
    );
  });
  await dispatchJobs(res.jobs);
  return res;
}

/** Pedido de exclusão da cliente pelo número: apaga os dados de todos os pedidos dele na loja. */
export async function eraseCustomerDataByWhatsapp(input: {
  storeId: string;
  whatsapp: string;
  actorUserId: string;
}): Promise<EraseResult> {
  const phone = normalizeWhatsapp(input.whatsapp);
  if (!phone)
    throw new OrdersError(
      "invalid_input",
      "Confira o número de WhatsApp (com DDD).",
    );
  const res = await withStore(input.storeId, (tx) =>
    eraseWhere(
      tx,
      input.storeId,
      eq(orders.customerWhatsapp, phone),
      input.actorUserId,
    ),
  );
  await dispatchJobs(res.jobs);
  return res;
}

/** Quantos pedidos da loja têm este WhatsApp (para a confirmação na tela). */
export async function countOrdersByWhatsapp(
  storeId: string,
  whatsapp: string,
): Promise<number> {
  return withStore(storeId, async (tx) => {
    const rows = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(eq(orders.storeId, storeId), eq(orders.customerWhatsapp, whatsapp)),
      );
    return rows.length;
  });
}
