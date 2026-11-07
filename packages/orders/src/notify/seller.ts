// Notificações à vendedora (§6.9): pedido novo, pedido em espera, saldo baixo, perto de expirar.
// Push (PWA) + e-mail. Sem WhatsApp automático.

import { getSystemDb, schema } from "@capaki/db";
import {
  autoRenewChargeAfter,
  availableCredits,
  findCreditPack,
  formatBrl,
  isAutoRenewReady,
} from "@capaki/domain";
import type { JobPayloads } from "@capaki/queue";
import { and, eq, sql } from "drizzle-orm";
import { sendEmail, simpleEmailHtml } from "./email";
import { absoluteUrl, type PushMessage, sendPush } from "./push";

const { stores, orders, autoRenewSettings, autoRenewCycles } = schema;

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

export interface AutoRenewNotificationContext {
  packName: string;
  credits: number;
  amountCents: number;
  chargeAfter: Date;
  /** "Visa •••• 4242" (null = sem cartão cadastrado). */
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
    autoRenew?: AutoRenewNotificationContext;
  },
): SellerNotification {
  const n = ctx.orderNumber !== undefined ? `#${ctx.orderNumber}` : "";
  const who = ctx.customerName ? ` de ${ctx.customerName}` : "";
  const total =
    ctx.totalCents !== undefined ? ` · ${formatBrl(ctx.totalCents)}` : "";
  const orderUrl = ctx.orderId
    ? `/painel/pedidos/${ctx.orderId}`
    : "/painel/pedidos";
  const r = ctx.autoRenew;
  const renewal = r
    ? `pacote ${r.packName} (${r.credits} créditos, ${formatBrl(r.amountCents)})`
    : "pacote escolhido";
  const card = r?.card ? ` no cartão ${r.card}` : "";
  const left =
    ctx.available === 1
      ? "Resta 1 crédito disponível"
      : `Restam ${ctx.available} créditos disponíveis`;
  switch (kind) {
    case "auto_renew_notice":
      return {
        title: "Seus créditos estão acabando",
        subject: "Seus créditos estão acabando: renovação automática agendada",
        body: `${left}. Em ${r ? formatChargeDate(r.chargeAfter) : "24 horas"} vamos renovar o ${renewal}${card}. Não quer renovar agora? Desative em Créditos antes disso.`,
        url: "/painel/creditos#renovacao",
        tag: "auto-renew",
        actionLabel: "Ver renovação automática",
      };
    case "auto_renew_succeeded":
      return {
        title: "Créditos renovados",
        subject: `Créditos renovados: +${r?.credits ?? ""} créditos`.trim(),
        body: `A renovação automática cobrou o ${renewal}${card}. Os créditos já estão no seu saldo.`,
        url: "/painel/creditos",
        tag: "auto-renew",
        actionLabel: "Ver créditos",
      };
    case "auto_renew_failed":
      return {
        title: "Não conseguimos renovar seus créditos",
        subject: "Não conseguimos renovar seus créditos",
        body: `A cobrança do ${renewal}${card} foi recusada e a renovação automática foi desativada. Confira o cartão ou compre um pacote para não deixar pedidos em espera.`,
        url: "/painel/creditos#renovacao",
        tag: "auto-renew",
        actionLabel: "Resolver agora",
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

  // Renovação automática: contexto do ciclo; aviso velho (ciclo já encerrado) não sai.
  let autoRenew: AutoRenewNotificationContext | undefined;
  if (data.kind.startsWith("auto_renew_")) {
    if (!data.autoRenewCycleId) return { push: 0, email: false };
    const [cycle] = await db
      .select()
      .from(autoRenewCycles)
      .where(eq(autoRenewCycles.id, data.autoRenewCycleId));
    if (!cycle) return { push: 0, email: false };
    if (data.kind === "auto_renew_notice" && cycle.status !== "notified")
      return { push: 0, email: false };
    const [settings] = await db
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, store.id));
    autoRenew = {
      packName: findCreditPack(cycle.packKey)?.name ?? cycle.packKey,
      credits: cycle.credits,
      amountCents: cycle.amountCents,
      chargeAfter: cycle.chargeAfter,
      card: settings?.cardLast4
        ? `${cardBrandLabel(settings.cardBrand)} •••• ${settings.cardLast4}`
        : null,
    };
  }
  // Com a renovação automática pronta, o aviso dela substitui o de saldo baixo.
  if (data.kind === "low_balance") {
    const [settings] = await db
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, store.id));
    if (
      settings &&
      isAutoRenewReady({
        enabled: settings.enabled,
        hasCard: Boolean(settings.providerPaymentProfileId),
        pack: findCreditPack(settings.packKey) ?? null,
      })
    )
      return { push: 0, email: false };
  }

  const sentAt = new Date();
  if (data.kind === "auto_renew_notice" && autoRenew)
    autoRenew.chargeAfter = new Date(
      Math.max(
        autoRenew.chargeAfter.getTime(),
        autoRenewChargeAfter(sentAt).getTime(),
      ),
    );
  const message = buildSellerNotification(data.kind, {
    orderId: order?.id,
    orderNumber: order?.number,
    customerName: order?.customerName,
    totalCents: order?.totalCents,
    available: availableCredits({
      balance: store.creditBalance,
      reserved: store.creditReserved,
    }),
    autoRenew,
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
  // Aviso entregue: a cobrança só sai 24 h depois daqui (o mesmo horário que foi escrito no aviso).
  if (data.kind === "auto_renew_notice" && data.autoRenewCycleId && autoRenew)
    await db
      .update(autoRenewCycles)
      .set({ noticeSentAt: sentAt, chargeAfter: autoRenew.chargeAfter })
      .where(
        and(
          eq(autoRenewCycles.id, data.autoRenewCycleId),
          eq(autoRenewCycles.status, "notified"),
        ),
      );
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
