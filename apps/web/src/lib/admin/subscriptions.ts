// Assinaturas no painel admin (spec §9): plano de cada loja, uso do plano, receita mensal recorrente e
// cancelamentos. Admin é cross-tenant: conexão de sistema. Toda página que chama isto passa por `assertAdmin()`.
import "server-only";
import { getSystemDb } from "@capaki/db";
import {
  churnRate,
  findCreditPack,
  isLowUsageAlert,
  type PlanUsage,
  planUsage,
  type RecurringRevenue,
  recurringRevenue,
  type SubscriptionStatus,
  USAGE_WINDOW_DAYS,
} from "@capaki/domain";
import { sql } from "drizzle-orm";

/** Início do mês corrente no fuso de Brasília, como timestamptz. */
const monthStart = sql`(date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`;

export interface StorePlan {
  storeId: string;
  planName: string;
  planCredits: number;
  status: SubscriptionStatus;
  priceCents: number;
  /** Próxima cobrança (fim do mês pago). */
  nextChargeAt: Date | null;
  cancelledAt: Date | null;
  subscribedAt: Date;
  /** Créditos consumidos nos últimos USAGE_WINDOW_DAYS dias. */
  consumed: number;
  usage: PlanUsage;
  /** Pouco uso depois das primeiras semanas: risco de cancelar. */
  lowUsageAlert: boolean;
}

interface PlanRow extends Record<string, unknown> {
  store_id: string;
  pack_key: string;
  status: SubscriptionStatus;
  price_cents: number;
  current_period_end: Date | string | null;
  cancelled_at: Date | string | null;
  created_at: Date | string;
  consumed: number;
}

const toDate = (v: Date | string | null): Date | null =>
  v === null ? null : v instanceof Date ? v : new Date(v);

/** Assinatura mais recente de cada loja (a viva, ou a última cancelada) com o consumo da janela. */
export async function listStorePlans(): Promise<Map<string, StorePlan>> {
  const rows = await getSystemDb().execute<PlanRow>(sql`
    select s.store_id, s.pack_key, s.status, s.price_cents, s.current_period_end, s.cancelled_at, s.created_at,
      coalesce((
        select sum(-l.balance_delta)::int from credit_ledger l
        where l.store_id = s.store_id and l.kind = 'consume'
          and l.created_at >= now() - make_interval(days => ${USAGE_WINDOW_DAYS})
      ), 0) as consumed
    from (
      select distinct on (store_id) * from subscriptions
      where store_id is not null
      order by store_id, (status <> 'cancelled') desc, created_at desc
    ) s
  `);
  const now = new Date();
  const map = new Map<string, StorePlan>();
  for (const r of rows) {
    const pack = findCreditPack(r.pack_key);
    const planCredits = pack?.credits ?? 0;
    const consumed = Number(r.consumed);
    const usage = planUsage(consumed, planCredits);
    const subscribedAt = toDate(r.created_at) ?? now;
    map.set(r.store_id, {
      storeId: r.store_id,
      planName: pack?.name ?? r.pack_key,
      planCredits,
      status: r.status,
      priceCents: Number(r.price_cents),
      nextChargeAt: toDate(r.current_period_end),
      cancelledAt: toDate(r.cancelled_at),
      subscribedAt,
      consumed,
      usage,
      lowUsageAlert:
        r.status === "active" && isLowUsageAlert(usage, subscribedAt, now),
    });
  }
  return map;
}

export interface SubscriptionMetrics extends RecurringRevenue {
  /** Assinaturas com a primeira cobrança aprovada neste mês. */
  newThisMonth: number;
  /** Pagantes que cancelaram neste mês (pela vendedora ou no Mercado Pago). */
  cancelledThisMonth: number;
  payingAtMonthStart: number;
  /** null = não havia pagantes no início do mês. */
  churnRate: number | null;
  /** Ticket médio das mensalidades em dia. */
  averageCents: number;
}

export async function getSubscriptionMetrics(): Promise<SubscriptionMetrics> {
  const db = getSystemDb();
  const [live, [counts]] = await Promise.all([
    db.execute<{ status: SubscriptionStatus; price_cents: number }>(
      sql`select status, price_cents from subscriptions where status in ('active', 'past_due')`,
    ),
    db.execute<{
      new_this_month: number;
      cancelled_this_month: number;
      paying_at_start: number;
    }>(sql`
      with first_paid as (
        select subscription_id, min(approved_at) as at from payments
        where status = 'approved' and subscription_id is not null
        group by subscription_id
      )
      select
        (select count(*)::int from first_paid where at >= ${monthStart}) as new_this_month,
        (select count(*)::int from subscriptions s join first_paid f on f.subscription_id = s.id
          where s.cancelled_at >= ${monthStart} and s.cancel_reason in ('user', 'provider')) as cancelled_this_month,
        (select count(*)::int from subscriptions s join first_paid f on f.subscription_id = s.id
          where f.at < ${monthStart} and (s.cancelled_at is null or s.cancelled_at >= ${monthStart})) as paying_at_start
    `),
  ]);
  const revenue = recurringRevenue(
    [...live].map((r) => ({
      status: r.status,
      priceCents: Number(r.price_cents),
    })),
  );
  const payingAtMonthStart = Number(counts?.paying_at_start ?? 0);
  const cancelledThisMonth = Number(counts?.cancelled_this_month ?? 0);
  return {
    ...revenue,
    newThisMonth: Number(counts?.new_this_month ?? 0),
    cancelledThisMonth,
    payingAtMonthStart,
    churnRate: churnRate(payingAtMonthStart, cancelledThisMonth),
    averageCents:
      revenue.payingCount > 0
        ? Math.round(revenue.mrrCents / revenue.payingCount)
        : 0,
  };
}

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  pending: "Começando",
  authorized: "Aguardando 1ª cobrança",
  active: "Em dia",
  past_due: "Cobrança recusada",
  cancelled: "Cancelada",
};
