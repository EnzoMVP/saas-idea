// Notificações à vendedora (§6.9): pedido novo, pedido em espera, saldo baixo, perto de expirar.
// Push (PWA) + e-mail. Sem WhatsApp automático.

import { getSystemDb, schema } from "@capaki/db";
import { availableCredits, findCreditPack, formatBrl } from "@capaki/domain";
import type { JobPayloads } from "@capaki/queue";
import { eq, sql } from "drizzle-orm";
import { sendEmail, simpleEmailHtml } from "./email";
import { absoluteUrl, type PushMessage, sendPush } from "./push";

const { stores, orders, payments, subscriptions } = schema;

/** "07/11 às 15:10" no horário de Brasília. */
export function formatChargeDate(d: Date): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")} às ${get("hour")}:${get("minute")}`;
}

export interface SubscriptionNotificationContext {
  packName: string;
  credits: number;
  amountCents: number;
  /** Fim do mês pago (próxima cobrança), quando houver. */
  periodEnd: Date | null;
  /** "Visa •••• 4242" (null = sem final do cartão). */
  card: string | null;
}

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
    subscription?: SubscriptionNotificationContext;
  },
): SellerNotification {
  const n = ctx.orderNumber !== undefined ? `#${ctx.orderNumber}` : "";
  const who = ctx.customerName ? ` de ${ctx.customerName}` : "";
  const total =
    ctx.totalCents !== undefined ? ` · ${formatBrl(ctx.totalCents)}` : "";
  const orderUrl = ctx.orderId
    ? `/painel/pedidos/${ctx.orderId}`
    : "/painel/pedidos";
  const r = ctx.subscription;
  const plan = r
    ? `plano ${r.packName} (${r.credits} créditos, ${formatBrl(r.amountCents)})`
    : "seu plano";
  const card = r?.card ? ` no cartão ${r.card}` : "";
  const next = r?.periodEnd
    ? ` A próxima cobrança é em ${formatChargeDate(r.periodEnd)}.`
    : "";
  switch (kind) {
    case "subscription_paid":
      return {
        title: "Créditos do mês adicionados",
        subject: r
          ? `Mensalidade paga: +${r.credits} créditos`
          : "Mensalidade paga",
        body: `Recebemos o pagamento do ${plan}${card}. Os créditos já estão no seu saldo, somados aos que sobraram.${next}`,
        url: "/painel/creditos",
        tag: "subscription",
        actionLabel: "Ver créditos",
      };
    case "subscription_failed":
      return {
        title: "Não conseguimos cobrar sua mensalidade",
        subject: "Não conseguimos cobrar sua mensalidade",
        body: `A cobrança do ${plan}${card} foi recusada. O Mercado Pago vai tentar de novo nos próximos dias; para não ficar sem os créditos do mês, troque o cartão em Créditos. Sua loja continua no ar com os créditos que você tem.`,
        url: "/painel/creditos#plano",
        tag: "subscription",
        actionLabel: "Trocar o cartão",
      };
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
        body: `Chegou um pedido${who}${total}, mas seus créditos acabaram. Suba de plano para liberar agora: a diferença de créditos entra na hora.`,
        url: "/painel/creditos#plano",
        tag: `order-${ctx.orderId}`,
        actionLabel: "Subir de plano",
      };
    case "low_balance":
      return {
        title: "Seus créditos estão acabando",
        subject: "Seus créditos estão acabando",
        body:
          ctx.available === 1
            ? "Resta 1 crédito disponível. Suba de plano para não deixar pedidos em espera."
            : `Restam ${ctx.available} créditos disponíveis. Suba de plano para não deixar pedidos em espera.`,
        url: "/painel/creditos#plano",
        tag: "low-balance",
        actionLabel: "Subir de plano",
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

  // Assinatura: contexto da cobrança e do plano.
  let subscription: SubscriptionNotificationContext | undefined;
  if (data.kind.startsWith("subscription_")) {
    if (!data.paymentId) return { push: 0, email: false };
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, data.paymentId));
    if (!payment) return { push: 0, email: false };
    const [sub] = payment.subscriptionId
      ? await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.id, payment.subscriptionId))
      : [];
    subscription = {
      packName: findCreditPack(payment.packKey)?.name ?? payment.packKey,
      credits: payment.credits,
      amountCents: payment.amountCents,
      periodEnd: sub?.currentPeriodEnd ?? null,
      card: sub?.cardLast4
        ? `${cardBrandLabel(sub.cardBrand)} •••• ${sub.cardLast4}`
        : null,
    };
  }
  const message = buildSellerNotification(data.kind, {
    orderId: order?.id,
    orderNumber: order?.number,
    customerName: order?.customerName,
    totalCents: order?.totalCents,
    available: availableCredits({
      balance: store.creditBalance,
      reserved: store.creditReserved,
    }),
    subscription,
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

const CARD_BRANDS: Record<string, string> = {
  visa: "Visa",
  master: "Mastercard",
  elo: "Elo",
  amex: "Amex",
  hipercard: "Hipercard",
  debvisa: "Visa Débito",
  debmaster: "Mastercard Débito",
  debelo: "Elo Débito",
};

export function cardBrandLabel(brand: string | null): string {
  if (!brand) return "Cartão";
  return CARD_BRANDS[brand] ?? brand.charAt(0).toUpperCase() + brand.slice(1);
}
