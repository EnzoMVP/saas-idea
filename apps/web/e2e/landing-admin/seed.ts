// Semente idempotente para os testes do admin: lojas com prefixo "e2e-" (só elas são apagadas/recriadas).
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { getSystemDb, schema } from "@capaki/db";
import { inArray, sql } from "drizzle-orm";

export const SEED_STORES = {
  ana: "e2e-ana-papelaria",
  bia: "e2e-bia-cadernos",
  cris: "e2e-papelaria-da-cris",
} as const;

function loadEnv() {
  const file = resolve(__dirname, "../../.env.local");
  if (!process.env.DATABASE_URL && existsSync(file)) process.loadEnvFile(file);
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

export default async function seed() {
  loadEnv();
  const db = getSystemDb();
  const slugs = Object.values(SEED_STORES);

  await db.transaction(async (tx) => {
    const old = await tx
      .select({ id: schema.stores.id })
      .from(schema.stores)
      .where(inArray(schema.stores.slug, slugs));
    const ids = old.map((s) => s.id);
    if (ids.length > 0) {
      await tx.delete(schema.orders).where(inArray(schema.orders.storeId, ids));
      await tx
        .delete(schema.creditLedger)
        .where(inArray(schema.creditLedger.storeId, ids));
      await tx
        .delete(schema.payments)
        .where(inArray(schema.payments.storeId, ids));
      await tx
        .delete(schema.adminAuditLog)
        .where(inArray(schema.adminAuditLog.storeId, ids));
      await tx.delete(schema.stores).where(inArray(schema.stores.id, ids));
    }

    const [ana, bia, cris] = await tx
      .insert(schema.stores)
      .values([
        {
          ownerUserId: "e2e-user-ana",
          slug: SEED_STORES.ana,
          name: "Ana Papelaria",
          whatsapp: "5511999990001",
          creditBalance: 42,
          creditReserved: 3,
        },
        {
          ownerUserId: "e2e-user-bia",
          slug: SEED_STORES.bia,
          name: "Bia Cadernos",
          whatsapp: "5521999990002",
          status: "suspended",
          suspendedReason: "Teste: pagamento contestado",
          creditBalance: 5,
        },
        {
          ownerUserId: "e2e-user-cris",
          slug: SEED_STORES.cris,
          name: "Papelaria da Cris",
          whatsapp: "5531999990003",
          creditBalance: 0,
        },
      ])
      .returning();
    if (!ana || !bia || !cris) throw new Error("seed: lojas não criadas");

    const [pay] = await tx
      .insert(schema.payments)
      .values([
        {
          storeId: ana.id,
          packKey: "p400",
          credits: 400,
          amountCents: 59900,
          providerPaymentId: `e2e-${ana.id}-1`,
          status: "approved",
          createdAt: daysAgo(1),
          approvedAt: daysAgo(1),
        },
        {
          storeId: ana.id,
          packKey: "p100",
          credits: 100,
          amountCents: 19900,
          providerPaymentId: `e2e-${ana.id}-2`,
          status: "pending",
        },
        {
          storeId: bia.id,
          packKey: "p30",
          credits: 30,
          amountCents: 8990,
          providerPaymentId: `e2e-${bia.id}-1`,
          status: "refunded",
          createdAt: daysAgo(3),
        },
      ])
      .returning();

    await tx.insert(schema.creditLedger).values([
      {
        storeId: ana.id,
        kind: "purchase",
        balanceDelta: 60,
        balanceAfter: 60,
        reservedAfter: 0,
        paymentId: pay?.id,
        actor: "system",
        createdAt: daysAgo(1),
      },
      {
        storeId: ana.id,
        kind: "consume",
        balanceDelta: -18,
        reservedDelta: 0,
        balanceAfter: 42,
        reservedAfter: 0,
        actor: "e2e-user-ana",
        createdAt: daysAgo(0.5),
      },
      {
        storeId: ana.id,
        kind: "reserve",
        reservedDelta: 3,
        balanceAfter: 42,
        reservedAfter: 3,
        actor: "system",
      },
      {
        storeId: bia.id,
        kind: "manual_adjustment",
        balanceDelta: 5,
        balanceAfter: 5,
        reservedAfter: 0,
        reason: "Cortesia de boas-vindas",
        actor: "admin",
        createdAt: daysAgo(2),
      },
    ]);

    // Pedidos: 2 aprovados no mês (3 itens) e 1 aguardando aprovação na Ana.
    const now = new Date();
    const orders = await tx
      .insert(schema.orders)
      .values([
        {
          storeId: ana.id,
          number: 1,
          status: "approved",
          customerName: "Mariana",
          trackingToken: `e2e-${ana.id}-1`,
          totalCents: 12980,
          creditsRequired: 2,
          approvedAt: now,
        },
        {
          storeId: ana.id,
          number: 2,
          status: "delivered",
          customerName: "Júlia",
          trackingToken: `e2e-${ana.id}-2`,
          totalCents: 5990,
          creditsRequired: 1,
          approvedAt: now,
          deliveredAt: now,
        },
        {
          storeId: ana.id,
          number: 3,
          status: "awaiting_approval",
          customerName: "Carla",
          trackingToken: `e2e-${ana.id}-3`,
          totalCents: 17970,
          creditsRequired: 3,
        },
      ])
      .returning({
        id: schema.orders.id,
        credits: schema.orders.creditsRequired,
      });

    for (const order of orders) {
      for (let i = 0; i < order.credits; i++) {
        await tx.execute(sql`
          insert into order_items (store_id, order_id, position, mode, product_name, size_label,
            print_spec, unit_price_cents, quantity, design)
          values (${ana.id}, ${order.id}, ${i + 1}, 'ready_design', 'Agenda 2027', 'A5',
            '{}'::jsonb, 5990, 1, '{}'::jsonb)`);
      }
    }
  });
}
