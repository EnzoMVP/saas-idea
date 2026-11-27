// Reconquista (§5.4.3) contra o Postgres local, com a assinatura simulada: sequência de e-mails, oferta de
// 15% no primeiro mês (o valor volta ao normal depois), quem assinou ou pediu para sair não recebe mais.
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { findCreditPack, winbackIntroPriceCents } from "@capaki/domain";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailMessage } from "./notify/email";

const enqueue = vi.fn(async (..._args: unknown[]) => "job-id");
vi.mock("@capaki/queue", () => ({ enqueue }));
const {
  getUserSubscription,
  runWinback,
  setEmailSender,
  startFirstSubscription,
  unsubscribeLead,
  winbackOfferForUser,
} = await import("./index").then(async (m) => ({
  ...m,
  setEmailSender: (await import("./notify/email")).setEmailSender,
}));

const db = getSystemDb();
const { leads, payments, subscriptions } = schema;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const APP = "https://loja.test";

const sent: EmailMessage[] = [];
const emails: string[] = [];
const users: string[] = [];

beforeEach(() => {
  sent.length = 0;
  setEmailSender({
    async send(m) {
      sent.push(m);
    },
  });
});

afterAll(async () => {
  setEmailSender(undefined);
  if (users.length) {
    await db.delete(payments).where(inArray(payments.userId, users));
    await db.delete(subscriptions).where(inArray(subscriptions.userId, users));
  }
  if (emails.length) await db.delete(leads).where(inArray(leads.email, emails));
});

async function newLead(createdAt: Date, userId: string | null = null) {
  const email = `reconquista-${randomUUID().slice(0, 8)}@example.com`;
  emails.push(email);
  const [row] = await db
    .insert(leads)
    .values({
      email,
      whatsapp: "5521999998888",
      source: "criar-loja",
      userId,
      createdAt,
      updatedAt: createdAt,
    })
    .returning();
  if (!row) throw new Error("lead");
  return row;
}

const sentTo = (email: string) => sent.filter((m) => m.to === email);

describe("sequência de e-mails", () => {
  it("1 h, 1 dia, 1 semana (oferta), 2 semanas (oferta) e para", async () => {
    const t0 = new Date(Date.now() - 30 * 60_000);
    const lead = await newLead(t0);
    const run = (ms: number) =>
      runWinback({ appUrl: APP, now: new Date(t0.getTime() + ms) });

    await run(30 * 60_000);
    expect(sentTo(lead.email)).toHaveLength(0);

    await run(HOUR);
    await run(HOUR + 60_000); // não repete
    expect(sentTo(lead.email).map((m) => m.subject)).toEqual([
      "Sua loja ficou pela metade",
    ]);
    const first = sentTo(lead.email)[0];
    expect(first?.text).toContain(`${APP}/volta/${lead.id}`);
    expect(first?.headers?.["List-Unsubscribe"]).toBe(
      `<${APP}/api/contato/sair/${lead.id}>`,
    );

    await run(DAY);
    await run(7 * DAY);
    const [afterOffer] = await db
      .select()
      .from(leads)
      .where(eq(leads.id, lead.id));
    expect(afterOffer?.winbackStep).toBe(3);
    expect(afterOffer?.offerExpiresAt?.getTime()).toBe(t0.getTime() + 14 * DAY);
    await run(14 * DAY);
    await run(20 * DAY);
    const subjects = sentTo(lead.email).map((m) => m.subject);
    expect(subjects).toHaveLength(4);
    expect(subjects[2]).toContain("15% de desconto");
    expect(subjects[3]).toContain("ainda está aqui");
  });

  it("quem pediu para sair não recebe", async () => {
    const t0 = new Date(Date.now() - 2 * HOUR);
    const lead = await newLead(t0);
    expect(await unsubscribeLead(lead.id)).toBe(true);
    await runWinback({ appUrl: APP });
    expect(sentTo(lead.email)).toHaveLength(0);
    expect(await unsubscribeLead("nao-existe")).toBe(false);
  });

  it("falha no envio: tenta de novo na próxima rodada", async () => {
    const t0 = new Date(Date.now() - 2 * HOUR);
    const lead = await newLead(t0);
    setEmailSender({
      async send(m) {
        if (m.to === lead.email) throw new Error("fora do ar");
      },
    });
    await runWinback({ appUrl: APP });
    setEmailSender({
      async send(m) {
        sent.push(m);
      },
    });
    await runWinback({ appUrl: APP });
    expect(sentTo(lead.email)).toHaveLength(1);
  });
});

describe("oferta no primeiro mês", () => {
  it("assina com 15% no 1º mês, recebe os créditos inteiros, depois preço normal e sai da sequência", async () => {
    const user = `test-winback-${randomUUID().slice(0, 8)}`;
    users.push(user);
    const t0 = new Date(Date.now() - 7 * DAY - HOUR);
    const lead = await newLead(t0, user);
    await db.update(leads).set({ winbackStep: 2 }).where(eq(leads.id, lead.id));
    await runWinback({ appUrl: APP });
    expect(await winbackOfferForUser(user, lead.email)).toMatchObject({
      percent: 15,
    });

    const pack = findCreditPack("p80");
    if (!pack) throw new Error("p80");
    const res = await startFirstSubscription({
      userId: user,
      email: lead.email,
      packKey: "p80",
      card: { token: "simulado-ok", paymentMethodId: "visa", last4: "4242" },
      coupon: null,
      backUrl: `${APP}/painel/comecar`,
    });
    expect(res.status).toBe("approved");
    const [pay] = await db
      .select()
      .from(payments)
      .where(eq(payments.userId, user));
    expect(pay?.amountCents).toBe(winbackIntroPriceCents(pack.priceCents));
    expect(pay?.credits).toBe(pack.credits);
    expect(await getUserSubscription(user)).toMatchObject({
      priceCents: pack.priceCents,
      introPriceCents: null,
      amountSyncPending: false,
    });

    // Assinou: o e-mail de 2 semanas não vai.
    await runWinback({
      appUrl: APP,
      now: new Date(t0.getTime() + 14 * DAY),
    });
    expect(sentTo(lead.email)).toHaveLength(1);
  });

  it("sem oferta: preço cheio", async () => {
    const user = `test-winback-${randomUUID().slice(0, 8)}`;
    users.push(user);
    expect(await winbackOfferForUser(user, `${user}@example.com`)).toBeNull();
  });
});
