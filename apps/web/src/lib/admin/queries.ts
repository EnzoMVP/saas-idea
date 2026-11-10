// Consultas do painel admin. Admin é cross-tenant: usa a conexão de sistema (ignora RLS).
// Toda página/ação que chama estas funções precisa passar por `assertAdmin()` antes.
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { and, desc, eq, gte, ilike, or, type SQL, sql } from "drizzle-orm";

const { stores, orders, orderItems, payments, creditLedger, adminAuditLog } =
  schema;

/** Início do mês corrente no fuso de Brasília, como timestamptz. */
const monthStart = sql`(date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`;

/** Tabela de usuários do Better Auth (módulo de auth). Pode não existir antes da integração. */
async function hasUserTable(): Promise<boolean> {
  const rows = await getSystemDb().execute<{ exists: boolean }>(
    sql`select to_regclass('public."user"') is not null as "exists"`,
  );
  return rows[0]?.exists === true;
}

async function ownerEmails(userIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (userIds.length === 0 || !(await hasUserTable())) return map;
  const rows = await getSystemDb().execute<{ id: string; email: string }>(
    sql`select id, email from "user" where id in ${userIds}`,
  );
  for (const row of rows) map.set(row.id, row.email);
  return map;
}

function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export interface StoreRow {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  /** Conta encerrada pela vendedora (§7): fora do ar, apagada 30 dias depois. */
  closedAt: Date | null;
  ownerEmail: string | null;
  balance: number;
  reserved: number;
  available: number;
  ordersThisMonth: number;
  lastActivityAt: Date | null;
  createdAt: Date;
}

// Coluna da loja escrita com a tabela explícita: dentro do `select` o drizzle renderiza `${stores.id}`
// sem qualificar ("id"), e na subconsulta isso viraria o id do pedido.
const storeIdRef = sql.raw(`"stores"."id"`);
const ordersThisMonthSql = sql<number>`(select count(*)::int from ${orders} o where o.store_id = ${storeIdRef} and o.submitted_at >= ${monthStart})`;
const lastActivitySql = sql`greatest("stores"."updated_at", (select max(o.submitted_at) from ${orders} o where o.store_id = ${storeIdRef}), (select max(l.created_at) from ${creditLedger} l where l.store_id = ${storeIdRef}))`;

export async function listStores(search: string): Promise<StoreRow[]> {
  const db = getSystemDb();
  let where: SQL | undefined;
  if (search) {
    const pattern = likePattern(search);
    const byEmail = (await hasUserTable())
      ? sql`exists (select 1 from "user" u where u.id = ${stores.ownerUserId} and u.email ilike ${pattern})`
      : undefined;
    where = or(
      ilike(stores.name, pattern),
      ilike(stores.slug, pattern),
      byEmail,
    );
  }
  const rows = await db
    .select({
      id: stores.id,
      name: stores.name,
      slug: stores.slug,
      status: stores.status,
      closedAt: stores.closedAt,
      ownerUserId: stores.ownerUserId,
      balance: stores.creditBalance,
      reserved: stores.creditReserved,
      createdAt: stores.createdAt,
      ordersThisMonth: ordersThisMonthSql.mapWith(Number),
      lastActivityAt: lastActivitySql.mapWith(stores.updatedAt),
    })
    .from(stores)
    .where(where)
    .orderBy(desc(lastActivitySql))
    .limit(200);

  const emails = await ownerEmails(rows.map((r) => r.ownerUserId));
  return rows.map(({ ownerUserId, ...r }) => ({
    ...r,
    ownerEmail: emails.get(ownerUserId) ?? null,
    available: r.balance - r.reserved,
  }));
}

export async function getStoreDetail(storeId: string) {
  const db = getSystemDb();
  const [store] = await db
    .select({
      id: stores.id,
      name: stores.name,
      slug: stores.slug,
      whatsapp: stores.whatsapp,
      status: stores.status,
      closedAt: stores.closedAt,
      suspendedReason: stores.suspendedReason,
      ownerUserId: stores.ownerUserId,
      balance: stores.creditBalance,
      reserved: stores.creditReserved,
      createdAt: stores.createdAt,
      ordersThisMonth: ordersThisMonthSql.mapWith(Number),
      lastActivityAt: lastActivitySql.mapWith(stores.updatedAt),
    })
    .from(stores)
    .where(eq(stores.id, storeId));
  if (!store) return null;

  const [ledger, storePayments, audit, emails, [products]] = await Promise.all([
    db
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.storeId, storeId))
      .orderBy(desc(creditLedger.createdAt))
      .limit(200),
    db
      .select()
      .from(payments)
      .where(eq(payments.storeId, storeId))
      .orderBy(desc(payments.createdAt))
      .limit(100),
    db
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.storeId, storeId))
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(50),
    ownerEmails([store.ownerUserId]),
    db
      .select({ count: sql<number>`count(*)::int`.mapWith(Number) })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(eq(orders.storeId, storeId), gte(orders.approvedAt, monthStart)),
      ),
  ]);

  return {
    ...store,
    available: store.balance - store.reserved,
    ownerEmail: emails.get(store.ownerUserId) ?? null,
    productsThisMonth: products?.count ?? 0,
    ledger,
    payments: storePayments,
    audit,
  };
}

export type StoreDetail = NonNullable<
  Awaited<ReturnType<typeof getStoreDetail>>
>;

export interface PlatformMetrics {
  month: Date;
  totalStores: number;
  activeStores: number;
  suspendedStores: number;
  newStoresThisMonth: number;
  storesWithOrdersThisMonth: number;
  ordersThisMonth: number;
  /** Itens de pedidos aprovados no mês (= créditos consumidos = produtos gerados). */
  productsThisMonth: number;
  revenueThisMonthCents: number;
  creditsSoldThisMonth: number;
  approvedPaymentsThisMonth: number;
  creditsOutstanding: number;
}

export async function getMetrics(): Promise<PlatformMetrics> {
  const db = getSystemDb();
  const count = sql<number>`count(*)::int`.mapWith(Number);
  const [[storeStats], [orderStats], [productStats], [paymentStats]] =
    await Promise.all([
      db
        .select({
          total: count,
          active:
            sql<number>`count(*) filter (where ${stores.status} = 'active' and ${stores.closedAt} is null)::int`.mapWith(
              Number,
            ),
          suspended:
            sql<number>`count(*) filter (where ${stores.status} = 'suspended')::int`.mapWith(
              Number,
            ),
          newThisMonth:
            sql<number>`count(*) filter (where ${stores.createdAt} >= ${monthStart})::int`.mapWith(
              Number,
            ),
          outstanding:
            sql<number>`coalesce(sum(${stores.creditBalance}), 0)::int`.mapWith(
              Number,
            ),
        })
        .from(stores),
      db
        .select({
          orders: count,
          stores: sql<number>`count(distinct ${orders.storeId})::int`.mapWith(
            Number,
          ),
        })
        .from(orders)
        .where(gte(orders.submittedAt, monthStart)),
      db
        .select({ products: count })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(gte(orders.approvedAt, monthStart)),
      db
        .select({
          revenue:
            sql<number>`coalesce(sum(${payments.amountCents}), 0)::int`.mapWith(
              Number,
            ),
          credits:
            sql<number>`coalesce(sum(${payments.credits}), 0)::int`.mapWith(
              Number,
            ),
          count,
        })
        .from(payments)
        .where(
          and(
            eq(payments.status, "approved"),
            gte(payments.approvedAt, monthStart),
          ),
        ),
    ]);

  return {
    month: new Date(),
    totalStores: storeStats?.total ?? 0,
    activeStores: storeStats?.active ?? 0,
    suspendedStores: storeStats?.suspended ?? 0,
    newStoresThisMonth: storeStats?.newThisMonth ?? 0,
    creditsOutstanding: storeStats?.outstanding ?? 0,
    ordersThisMonth: orderStats?.orders ?? 0,
    storesWithOrdersThisMonth: orderStats?.stores ?? 0,
    productsThisMonth: productStats?.products ?? 0,
    revenueThisMonthCents: paymentStats?.revenue ?? 0,
    creditsSoldThisMonth: paymentStats?.credits ?? 0,
    approvedPaymentsThisMonth: paymentStats?.count ?? 0,
  };
}

export const PAYMENT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export async function listPayments(status: PaymentStatus | null) {
  return getSystemDb()
    .select({
      id: payments.id,
      storeId: payments.storeId,
      storeName: stores.name,
      storeSlug: stores.slug,
      packKey: payments.packKey,
      credits: payments.credits,
      amountCents: payments.amountCents,
      status: payments.status,
      providerPaymentId: payments.providerPaymentId,
      createdAt: payments.createdAt,
      approvedAt: payments.approvedAt,
    })
    .from(payments)
    .leftJoin(stores, eq(stores.id, payments.storeId))
    .where(status ? eq(payments.status, status) : undefined)
    .orderBy(desc(payments.createdAt))
    .limit(200);
}

/** Suspende ou reativa a loja e registra no log administrativo, na mesma transação. */
export async function setStoreStatus(
  storeId: string,
  status: "active" | "suspended",
  reason: string,
  actor: string,
): Promise<"ok" | "not_found" | "unchanged"> {
  return getSystemDb().transaction(async (tx) => {
    const [current] = await tx
      .select({ status: stores.status })
      .from(stores)
      .where(eq(stores.id, storeId))
      .for("update");
    if (!current) return "not_found";
    if (current.status === status) return "unchanged";
    await tx
      .update(stores)
      .set({
        status,
        suspendedReason: status === "suspended" ? reason : null,
      })
      .where(eq(stores.id, storeId));
    await tx.insert(adminAuditLog).values({
      storeId,
      action: status === "suspended" ? "suspend" : "reactivate",
      reason,
      actor,
    });
    return "ok";
  });
}
