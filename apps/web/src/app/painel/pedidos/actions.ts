"use server";

import {
  type CustomerDataScope,
  changeOrderStatus,
  editOrderItem,
  eraseOrderCustomerData,
  isOrdersError,
  requestPdfRender,
  type SellerTargetStatus,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { markOrdersSeen } from "@/lib/panel/new-orders-server";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

const SUCCESS: Record<SellerTargetStatus, string> = {
  approved: "Pedido aprovado. O PDF está sendo gerado.",
  rejected:
    "Pedido recusado. Os créditos reservados voltaram para o seu saldo.",
  in_production: "Pedido marcado como em produção.",
  delivered: "Pedido entregue. As imagens da cliente serão apagadas.",
};

const statusSchema = z.object({
  orderId: z.uuid(),
  to: z.enum(["approved", "rejected", "in_production", "delivered"]),
  note: z.string().max(500).optional(),
});

async function guard(fn: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await fn();
    refresh();
    return { ok: true, message };
  } catch (err) {
    if (isOrdersError(err)) return { ok: false, message: err.message };
    console.error("[pedidos] ação falhou", err);
    return {
      ok: false,
      message: "Algo deu errado. Tente de novo em instantes.",
    };
  }
}

export async function changeStatusAction(input: {
  orderId: string;
  to: SellerTargetStatus;
  note?: string;
}): Promise<ActionResult> {
  const session = await requireSeller();
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Pedido inválido." };
  return guard(async () => {
    await changeOrderStatus({
      storeId: session.store.id,
      orderId: parsed.data.orderId,
      to: parsed.data.to,
      actorUserId: session.userId,
      note: parsed.data.note ?? null,
    });
    return SUCCESS[parsed.data.to];
  });
}

export async function renderPdfAction(orderId: string): Promise<ActionResult> {
  const session = await requireSeller();
  if (!z.uuid().safeParse(orderId).success)
    return { ok: false, message: "Pedido inválido." };
  return guard(async () => {
    await requestPdfRender(session.store.id, orderId);
    return "Gerando o PDF. Ele aparece aqui em alguns segundos.";
  });
}

export async function saveItemEditAction(input: {
  orderId: string;
  itemId: string;
  design: unknown;
  optionIds?: Record<string, string>;
}): Promise<ActionResult> {
  const session = await requireSeller();
  if (
    !z.uuid().safeParse(input.orderId).success ||
    !z.uuid().safeParse(input.itemId).success
  )
    return { ok: false, message: "Item inválido." };
  return guard(async () => {
    const res = await editOrderItem({
      storeId: session.store.id,
      orderId: input.orderId,
      itemId: input.itemId,
      design: input.design,
      optionIds: input.optionIds,
      actorUserId: session.userId,
    });
    return `Correção salva (versão ${res.version}).`;
  });
}

/** LGPD (§7): apaga nome e WhatsApp da cliente deste pedido ou de todos os pedidos do número. */
export async function eraseCustomerDataAction(input: {
  orderId: string;
  scope: CustomerDataScope;
}): Promise<ActionResult> {
  const session = await requireSeller();
  const parsed = z
    .object({ orderId: z.uuid(), scope: z.enum(["order", "same_whatsapp"]) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: "Pedido inválido." };
  return guard(async () => {
    const res = await eraseOrderCustomerData({
      storeId: session.store.id,
      orderId: parsed.data.orderId,
      scope: parsed.data.scope,
      actorUserId: session.userId,
    });
    const n = res.erasedOrderIds.length;
    if (n === 0) return "Os dados da cliente já estavam apagados.";
    return n === 1
      ? "Nome e WhatsApp da cliente apagados deste pedido."
      : `Nome e WhatsApp da cliente apagados de ${n} pedidos.`;
  });
}

/**
 * Marca como vistos os pedidos enviados até `seenAt` (momento em que a tela foi montada): some o aviso de
 * pedidos novos do Início (§6.9). Chamado ao abrir a lista de pedidos e ao dispensar o aviso.
 */
export async function markOrdersSeenAction(seenAt: string): Promise<void> {
  const { store } = await requireSeller();
  await markOrdersSeen(store, typeof seenAt === "string" ? seenAt : null);
}
