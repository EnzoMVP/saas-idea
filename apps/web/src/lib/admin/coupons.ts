// Cupons de criadoras no admin (§5.4.2, §9): cadastrar, desativar e ver o desempenho de cada um.
// Conexão de sistema (cupons e pagamentos de todas as lojas).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { CREATOR_COUPON_BONUS_CREDITS } from "@capaki/domain";
import { desc, eq, sql } from "drizzle-orm";

export const COUPON_PERIODS = [
  { key: "30d", label: "Últimos 30 dias", days: 30 },
  { key: "90d", label: "Últimos 90 dias", days: 90 },
  { key: "tudo", label: "Desde o início", days: null },
] as const;
export type CouponPeriod = (typeof COUPON_PERIODS)[number]["key"];

export interface CouponStats {
  id: string;
  code: string;
  creatorName: string;
  active: boolean;
  bonusCredits: number;
  createdAt: Date;
  /** Compras aprovadas com o cupom no período (estornadas não contam). */
  purchases: number;
  /** Receita das compras aprovadas (centavos). */
  revenueCents: number;
  /** Quantas dessas pessoas já criaram a loja. */
  stores: number;
  /** Pagamentos com o cupom ainda aguardando o Mercado Pago. */
  pending: number;
  refunded: number;
  lastPurchaseAt: Date | null;
}

/** Ranking: mais compras primeiro (empate: mais receita). */
export async function listCouponStats(
  period: CouponPeriod,
): Promise<CouponStats[]> {
  const days = COUPON_PERIODS.find((p) => p.key === period)?.days ?? null;
  const since = days
    ? sql`and p.created_at >= now() - make_interval(days => ${days})`
    : sql``;
  const rows = await getSystemDb().execute<{
    id: string;
    code: string;
    creator_name: string;
    active: boolean;
    bonus_credits: number;
    created_at: string;
    purchases: string;
    revenue_cents: string;
    stores: string;
    pending: string;
    refunded: string;
    last_purchase_at: string | null;
  }>(sql`
    select c.id, c.code, c.creator_name, c.active, c.bonus_credits, c.created_at,
      count(p.id) filter (where p.status = 'approved') as purchases,
      coalesce(sum(p.amount_cents) filter (where p.status = 'approved'), 0) as revenue_cents,
      count(distinct p.store_id) filter (where p.status = 'approved' and p.store_id is not null) as stores,
      count(p.id) filter (where p.status = 'pending') as pending,
      count(p.id) filter (where p.status = 'refunded') as refunded,
      max(p.approved_at) filter (where p.status = 'approved') as last_purchase_at
    from creator_coupons c
    left join payments p on p.coupon_code = c.code ${since}
    group by c.id
    order by purchases desc, revenue_cents desc, c.created_at asc
  `);
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    creatorName: r.creator_name,
    active: r.active,
    bonusCredits: r.bonus_credits,
    createdAt: new Date(r.created_at),
    purchases: Number(r.purchases),
    revenueCents: Number(r.revenue_cents),
    stores: Number(r.stores),
    pending: Number(r.pending),
    refunded: Number(r.refunded),
    lastPurchaseAt: r.last_purchase_at ? new Date(r.last_purchase_at) : null,
  }));
}

export async function getCoupon(code: string) {
  const [row] = await getSystemDb()
    .select()
    .from(schema.creatorCoupons)
    .where(eq(schema.creatorCoupons.code, code));
  return row ?? null;
}

/** Compras feitas com o cupom (mais novas primeiro): quem comprou, pacote, valor e situação. */
export async function listCouponPurchases(code: string) {
  const { payments, stores, user } = schema;
  return getSystemDb()
    .select({
      id: payments.id,
      createdAt: payments.createdAt,
      approvedAt: payments.approvedAt,
      status: payments.status,
      packKey: payments.packKey,
      credits: payments.credits,
      bonus: payments.couponBonusCredits,
      amountCents: payments.amountCents,
      storeId: stores.id,
      storeName: stores.name,
      email: user.email,
    })
    .from(payments)
    .leftJoin(stores, eq(stores.id, payments.storeId))
    .leftJoin(user, eq(user.id, payments.userId))
    .where(eq(payments.couponCode, code))
    .orderBy(desc(payments.createdAt))
    .limit(300);
}

export type CreateCouponResult = { ok: true } | { ok: false; error: string };

export async function createCoupon(input: {
  code: string;
  creatorName: string;
}): Promise<CreateCouponResult> {
  const inserted = await getSystemDb()
    .insert(schema.creatorCoupons)
    .values({
      code: input.code,
      creatorName: input.creatorName,
      bonusCredits: CREATOR_COUPON_BONUS_CREDITS,
    })
    .onConflictDoNothing()
    .returning({ id: schema.creatorCoupons.id });
  return inserted.length > 0
    ? { ok: true }
    : { ok: false, error: `Já existe o cupom ${input.code}.` };
}

export async function setCouponActive(
  id: string,
  active: boolean,
): Promise<void> {
  await getSystemDb()
    .update(schema.creatorCoupons)
    .set({ active, updatedAt: new Date() })
    .where(eq(schema.creatorCoupons.id, id));
}
