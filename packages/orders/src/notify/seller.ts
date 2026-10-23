// Notificações à vendedora (§6.9): pedido novo, pedido em espera, saldo baixo, perto de expirar.
// Push (PWA) + e-mail. Sem WhatsApp automático.

import { getSystemDb, schema } from "@capaki/db";
import { availableCredits, formatBrl } from "@capaki/domain";
import type { JobPayloads } from "@capaki/queue";
import { eq, sql } from "drizzle-orm";
import { sendEmail, simpleEmailHtml } from "./email";
import { absoluteUrl, type PushMessage, sendPush } from "./push";

const { stores, orders } = schema;

export type SellerNotificationKind = JobPayloads["notify.seller"]["kind"];

export interface SellerNotification extends PushMessage {
  subject: string;
  actionLabel: string;
}

export function buildSellerNotification(
  kind: SellerNotificationKind,
  ctx: {
    orderId?: string;
    orderNumber?: number;
    customerName?: string | null;
    totalCents?: number;
    available: number;
  },
): SellerNotification {
  const n = ctx.orderNumber !== undefined ? `#${ctx.orderNumber}` : "";
  const who = ctx.customerName ? ` de ${ctx.customerName}` : "";
  const total =
    ctx.totalCents !== undefined ? ` · ${formatBrl(ctx.totalCents)}` : "";
  const orderUrl = ctx.orderId
    ? `/painel/pedidos/${ctx.orderId}`
    : "/painel/pedidos";
  switch (kind) {
    case "order_new":
      return {
        title: `Pedido novo ${n}`,
        subject: `Pedido novo ${n}${who}`,
        body: `Pedido${who}${total}. Combine o pagamento e aprove para gerar o PDF.`,
        url: orderUrl,
        tag: `order-${ctx.orderId}`,
        actionLabel: "Ver pedido",
      };
    case "order_held":
      return {
        title: `Pedido ${n} em espera`,
        subject: `Pedido ${n} em espera: faltam créditos`,
        body: `Chegou um pedido${who}${total}, mas seus créditos acabaram. Compre créditos para liberar.`,
        url: "/painel/creditos",
        tag: `order-${ctx.orderId}`,
        actionLabel: "Comprar créditos",
      };
    case "low_balance":
      return {
        title: "Seus créditos estão acabando",
        subject: "Seus créditos estão acabando",
        body:
          ctx.available === 1
            ? "Resta 1 crédito disponível. Recarregue para não deixar pedidos em espera."
            : `Restam ${ctx.available} créditos disponíveis. Recarregue para não deixar pedidos em espera.`,
        url: "/painel/creditos",
        tag: "low-balance",
        actionLabel: "Comprar créditos",
      };
    case "order_expiring":
      return {
        title: `Pedido ${n} expira amanhã`,
        subject: `Pedido ${n} expira amanhã`,
        body: `O pedido${who} ainda não foi aprovado e expira em menos de 24 horas.`,
        url: orderUrl,
        tag: `order-${ctx.orderId}`,
        actionLabel: "Ver pedido",
      };
  }
}

/** E-mail da dona da loja (tabela `user` do Better Auth; pode não existir em desenvolvimento). */
async function ownerEmail(ownerUserId: string): Promise<string | null> {
  try {
    const rows = await getSystemDb().execute<{ email: string }>(
      sql`select email from "user" where id = ${ownerUserId} limit 1`,
    );
    return rows[0]?.email ?? null;
  } catch {
    return null;
  }
}

export async function notifySeller(
  data: JobPayloads["notify.seller"],
): Promise<{ push: number; email: boolean }> {
  const db = getSystemDb();
  const [store] = await db
    .select()
    .from(stores)
    .where(eq(stores.id, data.storeId));
  if (!store) return { push: 0, email: false };
  const [order] = data.orderId
    ? await db.select().from(orders).where(eq(orders.id, data.orderId))
    : [];
  // Pedido mudou de situação desde que a tarefa foi criada: não manda aviso velho.
  if (
    data.kind === "order_expiring" &&
    order &&
    !["awaiting_credits", "awaiting_approval"].includes(order.status)
  )
    return { push: 0, email: false };

  const message = buildSellerNotification(data.kind, {
    orderId: order?.id,
    orderNumber: order?.number,
    customerName: order?.customerName,
    totalCents: order?.totalCents,
    available: availableCredits({
      balance: store.creditBalance,
      reserved: store.creditReserved,
    }),
  });
  const push = await sendPush(store.id, message);
  const email = await ownerEmail(store.ownerUserId);
  if (email) {
    await sendEmail({
      to: email,
      subject: message.subject,
      text: `${message.body}\n\n${message.actionLabel}: ${absoluteUrl(message.url)}`,
      html: simpleEmailHtml({
        title: message.title,
        body: message.body,
        actionLabel: message.actionLabel,
        actionUrl: absoluteUrl(message.url),
      }),
    });
  } else {
    console.log(
      `[notify] loja ${store.slug} sem e-mail cadastrado · ${message.subject}`,
    );
  }
  return { push: push.sent, email: Boolean(email) };
}
