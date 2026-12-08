// Mês grátis por convite (§5.4.4) contra o Postgres: uso único, loja sem pagamento, começo só com a loja pronta,
// lembretes e fim (sai o que sobrou dos créditos, a não ser que tenha assinado).
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { TRIAL_CREDITS } from "@capaki/domain";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const {
  claimTrialInvite,
  createStoreFromPurchase,
  createTrialInvite,
  findTrialInviteForLink,
  getStoreTrial,
  isOrdersError,
  listTrialInvites,
  openTrialInviteForUser,
  revokeTrialInvite,
  runTrials,
  startTrialIfReady,
} = await import("./index");
const f = await import("./test/fixtures");

const db = getSystemDb();
const { trialInvites, stores } = schema;
const DAY = 86_400_000;
const invites: string[] = [];
const userStores: string[] = [];

afterAll(async () => {
  if (invites.length)
    await db.delete(trialInvites).where(inArray(trialInvites.id, invites));
  if (userStores.length) {
    await db
      .delete(schema.creditLedger)
      .where(inArray(schema.creditLedger.storeId, userStores));
    await db.delete(stores).where(inArray(stores.id, userStores));
  }
  await f.dropTestStores();
});

async function invite(now = new Date()) {
  const r = await createTrialInvite({
    name: "Mari teste",
    createdBy: "admin",
    now,
  });
  invites.push(r.id);
  return r;
}

async function inviteRow(id: string) {
  const [row] = await db
    .select()
    .from(trialInvites)
    .where(eq(trialInvites.id, id));
  if (!row) throw new Error("convite");
  return row;
}

async function ownerOf(storeId: string) {
  const [s] = await db
    .select({ owner: stores.ownerUserId })
    .from(stores)
    .where(eq(stores.id, storeId));
  if (!s) throw new Error("loja");
  return s.owner;
}

async function markPublished(storeId: string) {
  await db
    .update(stores)
    .set({
      onboarding: {
        storeDone: true,
        materialsDone: true,
        productDone: true,
        coversDone: true,
        layoutDone: true,
        fontsDone: false,
        testSheetDone: false,
        publishedDone: true,
      },
    })
    .where(eq(stores.id, storeId));
}

/** Loja de teste (com produto) já no mês grátis. */
async function storeInTrial(now: Date) {
  const s = await f.createTestStore({ credits: 0 });
  const inv = await invite(now);
  const claim = await claimTrialInvite({
    userId: await ownerOf(s.storeId),
    token: inv.token,
    now,
  });
  expect(claim.ok).toBe(true);
  await markPublished(s.storeId);
  expect(await startTrialIfReady(s.storeId, now)).toBe(true);
  return { s, inv };
}

describe("convite de mês grátis", () => {
  it("cria a loja sem pagar com o convite; sem convite, não", async () => {
    const user = `test-trial-${randomUUID().slice(0, 8)}`;
    const t = randomUUID().slice(0, 8);
    const input = () => ({
      userId: user,
      storeId: randomUUID(),
      store: {
        name: `Loja ${t}`,
        slug: `convite-${t}`,
        whatsapp: "5511988887777",
      },
    });
    await expect(createStoreFromPurchase(input())).rejects.toSatisfy(
      (e: unknown) => isOrdersError(e) && e.code === "payment_required",
    );

    const inv = await invite();
    expect(await findTrialInviteForLink(inv.token)).toMatchObject({
      state: "open",
    });
    expect(
      (await claimTrialInvite({ userId: user, token: inv.token })).ok,
    ).toBe(true);
    expect(await findTrialInviteForLink(inv.token)).toMatchObject({
      state: "used",
    });
    expect(await openTrialInviteForUser(user)).toMatchObject({ id: inv.id });

    const created = await createStoreFromPurchase(input());
    userStores.push(created.storeId);
    expect(created.credits).toBe(0);
    expect((await inviteRow(inv.id)).storeId).toBe(created.storeId);
    expect(await openTrialInviteForUser(user)).toBeNull();
    // Ainda não está pronta: o mês grátis não começou.
    expect(await getStoreTrial(created.storeId)).toMatchObject({
      status: "setting_up",
      endsAt: null,
    });
  });

  it("uso único, prazo de 7 dias e cancelamento", async () => {
    const now = new Date();
    const inv = await invite(now);
    const a = `test-trial-${randomUUID().slice(0, 8)}`;
    const b = `test-trial-${randomUUID().slice(0, 8)}`;
    expect(
      (await claimTrialInvite({ userId: a, token: inv.token, now })).ok,
    ).toBe(true);
    // A mesma pessoa abrir de novo não tem problema; outra conta, não.
    expect(
      (await claimTrialInvite({ userId: a, token: inv.token, now })).ok,
    ).toBe(true);
    expect(
      await claimTrialInvite({ userId: b, token: inv.token, now }),
    ).toMatchObject({
      ok: false,
      reason: "used",
    });

    const late = await invite(now);
    expect(
      await claimTrialInvite({
        userId: b,
        token: late.token,
        now: new Date(now.getTime() + 7 * DAY),
      }),
    ).toMatchObject({ ok: false, reason: "closed" });

    const off = await invite(now);
    expect(await revokeTrialInvite(off.id)).toBe(true);
    expect(
      await claimTrialInvite({ userId: b, token: off.token }),
    ).toMatchObject({
      ok: false,
      reason: "closed",
    });
    expect(
      await claimTrialInvite({ userId: b, token: "naoexiste123" }),
    ).toMatchObject({
      ok: false,
      reason: "not_found",
    });
  });

  it("começa só com a loja pronta: credita 80 uma vez", async () => {
    const now = new Date();
    const s = await f.createTestStore({ credits: 0 });
    const inv = await invite(now);
    await claimTrialInvite({
      userId: await ownerOf(s.storeId),
      token: inv.token,
      now,
    });
    expect(await startTrialIfReady(s.storeId, now)).toBe(false);
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 0,
      reserved: 0,
    });

    await markPublished(s.storeId);
    expect(await startTrialIfReady(s.storeId, now)).toBe(true);
    expect(await startTrialIfReady(s.storeId, now)).toBe(false);
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: TRIAL_CREDITS,
      reserved: 0,
    });
    const kinds = (await f.ledgerOf(s.storeId)).map((e) => e.kind);
    expect(kinds).toEqual(["trial_credit"]);
    const trial = await getStoreTrial(s.storeId, now);
    expect(trial).toMatchObject({ status: "trial", daysLeft: 30 });
    const row = (await listTrialInvites(now)).find((r) => r.id === inv.id);
    expect(row).toMatchObject({ status: "trial", store: { hasProduct: true } });
  });

  it("o fim do tutorial guiado também conta como loja pronta", async () => {
    const now = new Date();
    const s = await f.createTestStore({ credits: 0 });
    const inv = await invite(now);
    await claimTrialInvite({
      userId: await ownerOf(s.storeId),
      token: inv.token,
      now,
    });
    await db
      .update(stores)
      .set({ tour: { acked: [], skipped: [], completedAt: now.toISOString() } })
      .where(eq(stores.id, s.storeId));
    expect(await startTrialIfReady(s.storeId, now)).toBe(true);
  });

  it("loja pronta depois do prazo de 7 dias: não começa", async () => {
    const now = new Date();
    const s = await f.createTestStore({ credits: 0 });
    const inv = await invite(now);
    await claimTrialInvite({
      userId: await ownerOf(s.storeId),
      token: inv.token,
      now,
    });
    await markPublished(s.storeId);
    expect(
      await startTrialIfReady(s.storeId, new Date(now.getTime() + 8 * DAY)),
    ).toBe(false);
  });

  it("loja com plano pago não usa convite", async () => {
    const s = await f.createTestStore({ credits: 0 });
    await db
      .update(schema.payments)
      .set({ status: "approved" })
      .where(
        eq(
          schema.payments.id,
          (await f.insertPayment({ storeId: s.storeId, packKey: "p80" })).id,
        ),
      );
    const inv = await invite();
    expect(
      await claimTrialInvite({
        userId: await ownerOf(s.storeId),
        token: inv.token,
      }),
    ).toMatchObject({ ok: false, reason: "already_paid" });
  });

  it("lembretes uma semana antes e no último dia, uma vez cada", async () => {
    const now = new Date();
    const { inv } = await storeInTrial(now);
    const appUrl = "https://exemplo.test";
    const week = new Date(now.getTime() + 23.5 * DAY);
    await runTrials({ appUrl, now: week });
    expect((await inviteRow(inv.id)).remindedStep).toBe(1);
    await runTrials({ appUrl, now: week });
    expect((await inviteRow(inv.id)).remindedStep).toBe(1);
    await runTrials({ appUrl, now: new Date(now.getTime() + 29.5 * DAY) });
    expect((await inviteRow(inv.id)).remindedStep).toBe(2);
  });

  it("fim sem assinar: sai o que sobrou; a loja continua", async () => {
    const now = new Date();
    const { s, inv } = await storeInTrial(now);
    const after = new Date(now.getTime() + 30 * DAY + 60_000);
    await runTrials({ appUrl: "https://exemplo.test", now: after });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 0,
      reserved: 0,
    });
    const ledger = await f.ledgerOf(s.storeId);
    expect(ledger.at(-1)).toMatchObject({
      kind: "trial_expired",
      balanceDelta: -TRIAL_CREDITS,
    });
    expect((await inviteRow(inv.id)).endedAt).not.toBeNull();
    // Rodar de novo não mexe em nada.
    await runTrials({ appUrl: "https://exemplo.test", now: after });
    expect(await f.ledgerOf(s.storeId)).toHaveLength(ledger.length);
    expect(await getStoreTrial(s.storeId, after)).toMatchObject({
      status: "ended",
    });
  });

  it("assinou durante o mês grátis: os créditos ficam", async () => {
    const now = new Date();
    const { s } = await storeInTrial(now);
    const p = await f.insertPayment({ storeId: s.storeId, packKey: "p80" });
    await db
      .update(schema.payments)
      .set({ status: "approved" })
      .where(eq(schema.payments.id, p.id));
    const after = new Date(now.getTime() + 31 * DAY);
    await runTrials({ appUrl: "https://exemplo.test", now: after });
    expect((await f.storeCredits(s.storeId)).balance).toBe(TRIAL_CREDITS);
    expect(await getStoreTrial(s.storeId, after)).toMatchObject({
      status: "subscribed",
    });
  });
});
