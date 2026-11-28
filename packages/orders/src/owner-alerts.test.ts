// Avisos ao dono (§9) contra o Postgres local: assinatura nova, cobrança recusada e cancelamento saem uma vez
// só; renovação não avisa; nada sai sem ADMIN_EMAILS.
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { inArray, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailMessage } from "./notify/email";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const { ownerAlertMessage, runOwnerAlerts, setEmailSender } = await import(
  "./index"
).then(async (m) => ({
  ...m,
  setEmailSender: (await import("./notify/email")).setEmailSender,
}));

const db = getSystemDb();
const { payments, subscriptions, ownerAlerts } = schema;
const APP = "https://loja.test";
const users: string[] = [];
const subIds: string[] = [];
const sent: EmailMessage[] = [];

beforeEach(() => {
  sent.length = 0;
  setEmailSender({
    async send(m) {
      sent.push(m);
    },
  });
  process.env.ADMIN_EMAILS = "dono@example.com";
});

afterAll(async () => {
  setEmailSender(undefined);
  delete process.env.ADMIN_EMAILS;
  if (users.length) {
    await db.delete(payments).where(inArray(payments.userId, users));
    await db.delete(subscriptions).where(inArray(subscriptions.userId, users));
  }
  for (const id of subIds)
    await db.delete(ownerAlerts).where(like(ownerAlerts.key, `%${id}%`));
});

async function newSubscription(
  values: Partial<typeof subscriptions.$inferInsert> = {},
) {
  const userId = `dono-${randomUUID().slice(0, 8)}`;
  users.push(userId);
  const [sub] = await db
    .insert(subscriptions)
    .values({
      userId,
      packKey: "p80",
      priceCents: 15990,
      status: "active",
      ...values,
    })
    .returning();
  if (!sub) throw new Error("sub");
  subIds.push(sub.id);
  return sub;
}

async function charge(
  sub: { id: string; userId: string },
  status: "approved" | "rejected",
  at: Date,
) {
  const [p] = await db
    .insert(payments)
    .values({
      userId: sub.userId,
      subscriptionId: sub.id,
      source: "subscription",
      packKey: "p80",
      credits: 80,
      amountCents: 15990,
      status,
      createdAt: at,
      approvedAt: status === "approved" ? at : null,
    })
    .returning();
  if (!p) throw new Error("payment");
  return p;
}

const mine = (id: string) => sent.filter((m) => m.text.includes(id));

describe("avisos ao dono", () => {
  it("assinatura nova uma vez; renovação não avisa", async () => {
    const sub = await newSubscription({ couponCode: "MARI" });
    const first = await charge(sub, "approved", new Date(Date.now() - 60_000));
    await runOwnerAlerts({ appUrl: APP });
    await runOwnerAlerts({ appUrl: APP }); // não repete
    const news = sent.filter((m) => m.subject.startsWith("Nova assinatura"));
    const ours = news.filter((m) => m.text.includes(`${APP}/admin/pagamentos`));
    expect(ours.length).toBeGreaterThanOrEqual(1);
    const keys = await db
      .select()
      .from(ownerAlerts)
      .where(like(ownerAlerts.key, `nova:${first.id}`));
    expect(keys).toHaveLength(1);

    sent.length = 0;
    await charge(sub, "approved", new Date()); // renovação
    await runOwnerAlerts({ appUrl: APP });
    expect(sent.filter((m) => m.subject.startsWith("Nova assinatura"))).toEqual(
      [],
    );
  });

  it("cobrança recusada e cancelamento avisam", async () => {
    const sub = await newSubscription({ status: "past_due" });
    const bad = await charge(sub, "rejected", new Date());
    const gone = await newSubscription({
      status: "cancelled",
      cancelReason: "user",
      cancelledAt: new Date(),
    });
    await runOwnerAlerts({ appUrl: APP });
    const keys = (
      await db
        .select()
        .from(ownerAlerts)
        .where(
          inArray(ownerAlerts.key, [
            `recusada:${bad.id}`,
            `cancelou:${gone.id}`,
          ]),
        )
    ).map((k) => k.key);
    expect(keys.sort()).toEqual(
      [`cancelou:${gone.id}`, `recusada:${bad.id}`].sort(),
    );
    expect(sent.every((m) => m.to.toString() === "dono@example.com")).toBe(
      true,
    );
  });

  it("primeira cobrança que falha não conta como cancelamento", async () => {
    const sub = await newSubscription({
      status: "cancelled",
      cancelReason: "first_charge_failed",
      cancelledAt: new Date(),
    });
    await runOwnerAlerts({ appUrl: APP });
    expect(mine(sub.id)).toEqual([]);
    const keys = await db
      .select()
      .from(ownerAlerts)
      .where(like(ownerAlerts.key, `cancelou:${sub.id}`));
    expect(keys).toEqual([]);
  });

  it("sem ADMIN_EMAILS não manda nem registra", async () => {
    delete process.env.ADMIN_EMAILS;
    const sub = await newSubscription();
    const p = await charge(sub, "approved", new Date());
    expect(await runOwnerAlerts({ appUrl: APP })).toEqual({
      sent: 0,
      failed: 0,
    });
    const keys = await db
      .select()
      .from(ownerAlerts)
      .where(like(ownerAlerts.key, `nova:${p.id}`));
    expect(keys).toEqual([]);
  });
});

describe("ownerAlertMessage", () => {
  const base = {
    key: "k",
    at: new Date(),
    storeId: "loja-1",
    storeName: "Papelaria da Ana",
    email: "ana@example.com",
    packKey: "p80",
    amountCents: 15990,
  };
  it("textos com loja, plano, valor e link do admin", () => {
    const n = ownerAlertMessage(
      { ...base, kind: "new", couponCode: "MARI" },
      APP,
    );
    expect(n.subject).toBe("Nova assinatura: Papelaria da Ana · Popular");
    expect(n.text).toContain("R$ 159,90/mês");
    expect(n.text).toContain("cupom MARI");
    expect(n.actionUrl).toBe(`${APP}/admin/lojas/loja-1`);

    const f = ownerAlertMessage({ ...base, kind: "failed" }, APP);
    expect(f.subject).toBe("Cobrança recusada: Papelaria da Ana · Popular");
    expect(f.text).toContain("tenta de novo");

    const c = ownerAlertMessage(
      { ...base, kind: "cancelled", cancelReason: "provider" },
      APP,
    );
    expect(c.subject).toBe("Cancelou: Papelaria da Ana · Popular");
    expect(c.text).toContain("direto no Mercado Pago");
  });
  it("sem loja: usa o e-mail e leva aos pagamentos", () => {
    const m = ownerAlertMessage(
      {
        ...base,
        storeId: null,
        storeName: null,
        kind: "failed",
        firstCharge: true,
      },
      APP,
    );
    expect(m.subject).toBe("Cobrança recusada: ana@example.com · Popular");
    expect(m.text).toContain("primeira mensalidade");
    expect(m.actionUrl).toBe(`${APP}/admin/pagamentos`);
  });
});
