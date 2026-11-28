// Avisos ao dono da plataforma (spec §9): e-mail para ADMIN_EMAILS quando alguém assina (primeira mensalidade
// aprovada), cancela ou tem a cobrança recusada. Roda no worker a cada 10 min; cada evento sai uma vez só
// (`owner_alerts`). Olha só os últimos dias: um worker parado por horas não perde nada, e eventos antigos
// (antes desta função existir) não viram uma enxurrada.

import { getSystemDb, schema } from "@capaki/db";
import { findCreditPack, formatBrl } from "@capaki/domain";
import { sql } from "drizzle-orm";
import { sendEmail, simpleEmailHtml } from "./notify/email";

const { ownerAlerts } = schema;

/** Janela olhada a cada rodada. */
export const OWNER_ALERT_WINDOW_DAYS = 3;

export type OwnerAlertKind = "new" | "failed" | "cancelled";

export interface OwnerAlertEvent {
  key: string;
  kind: OwnerAlertKind;
  at: Date;
  storeId: string | null;
  storeName: string | null;
  email: string | null;
  packKey: string;
  amountCents: number;
  /** Cancelamento: "user" (pela vendedora) ou "provider" (no Mercado Pago). */
  cancelReason?: string | null;
  couponCode?: string | null;
  /** Cobrança recusada antes de a loja existir (primeira mensalidade): a assinatura cai sozinha. */
  firstCharge?: boolean;
}

interface Row extends Record<string, unknown> {
  key: string;
  kind: OwnerAlertKind;
  at: Date | string;
  store_id: string | null;
  store_name: string | null;
  email: string | null;
  pack_key: string;
  amount_cents: number;
  cancel_reason: string | null;
  coupon_code: string | null;
  first_charge: boolean | null;
}

/** Eventos da janela que ainda não foram avisados, do mais antigo para o mais novo. */
export async function pendingOwnerAlerts(
  now: Date = new Date(),
): Promise<OwnerAlertEvent[]> {
  const since = sql`${new Date(now.getTime() - OWNER_ALERT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()}::timestamptz`;
  const rows = await getSystemDb().execute<Row>(sql`
    with first_paid as (
      select distinct on (subscription_id) id, subscription_id from payments
      where status = 'approved' and subscription_id is not null
      order by subscription_id, approved_at, created_at
    ),
    events as (
      select 'nova:' || p.id as key, 'new' as kind, p.approved_at as at, s.store_id, s.user_id,
        s.pack_key, s.price_cents as amount_cents, null::text as cancel_reason, s.coupon_code,
        null::boolean as first_charge
      from first_paid f
      join payments p on p.id = f.id
      join subscriptions s on s.id = f.subscription_id
      where p.approved_at >= ${since}
      union all
      select 'recusada:' || p.id, 'failed', p.created_at, s.store_id, s.user_id,
        p.pack_key, p.amount_cents, null, null, s.store_id is null and s.current_period_end is null
      from payments p
      join subscriptions s on s.id = p.subscription_id
      where p.status in ('rejected', 'refunded') and p.created_at >= ${since}
      union all
      select 'cancelou:' || s.id, 'cancelled', s.cancelled_at, s.store_id, s.user_id,
        s.pack_key, s.price_cents, s.cancel_reason, null, null
      from subscriptions s
      where s.cancelled_at >= ${since} and s.cancel_reason in ('user', 'provider')
    )
    select e.key, e.kind, e.at, e.store_id, st.name as store_name, u.email, e.pack_key, e.amount_cents,
      e.cancel_reason, e.coupon_code, e.first_charge
    from events e
    left join stores st on st.id = e.store_id
    left join "user" u on u.id = e.user_id
    where not exists (select 1 from ${ownerAlerts} a where a.key = e.key)
    order by e.at
  `);
  return [...rows].map((r) => ({
    key: r.key,
    kind: r.kind,
    at: r.at instanceof Date ? r.at : new Date(r.at),
    storeId: r.store_id,
    storeName: r.store_name,
    email: r.email,
    packKey: r.pack_key,
    amountCents: Number(r.amount_cents),
    cancelReason: r.cancel_reason,
    couponCode: r.coupon_code,
    firstCharge: r.first_charge ?? false,
  }));
}

/** Texto do aviso. Puro (testado). */
export function ownerAlertMessage(
  e: OwnerAlertEvent,
  appUrl: string,
): { subject: string; text: string; actionUrl: string } {
  const plan = findCreditPack(e.packKey)?.name ?? e.packKey;
  const who = e.storeName ?? e.email ?? "Alguém";
  const contact = [e.storeName, e.email].filter(Boolean).join(" · ");
  const price = `${formatBrl(e.amountCents)}/mês`;
  const actionUrl = e.storeId
    ? `${appUrl}/admin/lojas/${e.storeId}`
    : `${appUrl}/admin/pagamentos`;
  switch (e.kind) {
    case "new":
      return {
        subject: `Nova assinatura: ${who} · ${plan}`,
        text: [
          `${contact || who} assinou o plano ${plan} (${price}).`,
          e.couponCode ? `Veio pelo cupom ${e.couponCode}.` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        actionUrl,
      };
    case "failed":
      return {
        subject: `Cobrança recusada: ${who} · ${plan}`,
        text: e.firstCharge
          ? `A primeira mensalidade de ${contact || who} (${plan}, ${price}) foi recusada. A assinatura não começa; a pessoa pode tentar de novo com outro cartão.`
          : `A mensalidade de ${contact || who} (${plan}, ${price}) foi recusada. O Mercado Pago tenta de novo nos próximos dias; vale mandar uma mensagem lembrando de conferir o cartão.`,
        actionUrl,
      };
    case "cancelled":
      return {
        subject: `Cancelou: ${who} · ${plan}`,
        text: `${contact || who} cancelou o plano ${plan} (${price})${e.cancelReason === "provider" ? " direto no Mercado Pago" : " pelo painel"}. Vale perguntar o motivo.`,
        actionUrl,
      };
  }
}

/** Destinatários: ADMIN_EMAILS (separados por vírgula). */
export function ownerAlertRecipients(
  raw: string | undefined = process.env.ADMIN_EMAILS,
): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Uma rodada: manda o que falta e registra. Sem ADMIN_EMAILS, não faz nada. */
export async function runOwnerAlerts(opts: {
  appUrl: string;
  now?: Date;
}): Promise<{ sent: number; failed: number }> {
  const to = ownerAlertRecipients();
  if (to.length === 0) return { sent: 0, failed: 0 };
  const events = await pendingOwnerAlerts(opts.now);
  let sent = 0;
  let failed = 0;
  for (const e of events) {
    const msg = ownerAlertMessage(e, opts.appUrl);
    try {
      await sendEmail({
        to,
        subject: msg.subject,
        text: `${msg.text}\n\n${msg.actionUrl}`,
        html: simpleEmailHtml({
          title: msg.subject,
          body: msg.text,
          actionLabel: "Abrir no admin",
          actionUrl: msg.actionUrl,
        }),
      });
      await getSystemDb()
        .insert(ownerAlerts)
        .values({ key: e.key })
        .onConflictDoNothing();
      sent++;
    } catch (err) {
      failed++;
      console.error(`[avisos ao dono] falha no aviso ${e.key}`, err);
    }
  }
  return { sent, failed };
}
