// Plano mensal (§5.5) contra o Postgres do worktree. Provedor em modo simulado (sem token do
// Mercado Pago): cartão "simulado" e cobrança aprovada na hora.
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { addOneMonth } from "@capaki/domain";
import { and, eq, inArray } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const { enqueue } = await import("@capaki/queue");
const {
  applyPaymentUpdate,
  autoRenewTick,
  cancelPlan,
  changePlan,
  chargePlanNow,
  createPendingPayment,
  createStoreFromPurchase,
  getAutoRenewStatus,
  removeAutoRenewCard,
  resumePlan,
  runAutoRenewSweep,
  saveAutoRenewCard,
  startFirstSubscription,
} = await import("./index");
const { notifySeller } = await import("./notify");
const f = await import("./test/fixtures");

const db = getSystemDb();
const { autoRenewCycles, autoRenewSettings, payments, stores, creditLedger } =
  schema;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const users: string[] = [];
const savedToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
beforeAll(() => {
  delete process.env.MERCADOPAGO_ACCESS_TOKEN;
});
afterAll(async () => {
  if (savedToken !== undefined)
    process.env.MERCADOPAGO_ACCESS_TOKEN = savedToken;
  await f.dropTestStores();
  const owned = await db
    .select({ id: stores.id })
    .from(stores)
    .where(inArray(stores.ownerUserId, users.length ? users : ["-"]));
  const ids = owned.map((s) => s.id);
  if (ids.length) {
    await db.delete(creditLedger).where(inArray(creditLedger.storeId, ids));
    await db
      .delete(autoRenewSettings)
      .where(inArray(autoRenewSettings.storeId, ids));
    await db.delete(payments).where(inArray(payments.storeId, ids));
    await db.delete(stores).where(inArray(stores.id, ids));
  }
  if (users.length)
    await db.delete(payments).where(inArray(payments.userId, users));
});
beforeEach(() => vi.mocked(enqueue).mockClear());

/** Avisos enfileirados (de uma loja: as varreduras também passam pelas lojas dos outros testes). */
function enqueued(kind: string, storeId?: string) {
  return vi.mocked(enqueue).mock.calls.filter(([name, data]) => {
    const d = data as { kind: string; storeId: string };
    return (
      name === "notify.seller" &&
      d.kind === kind &&
      (!storeId || d.storeId === storeId)
    );
  });
}

const card = (tag: string) => ({
  token: `tok-${tag}-${randomUUID().slice(0, 6)}`,
  paymentMethodId: "visa",
  paymentTypeId: "credit_card" as const,
  last4: "4242",
});

/** Loja com plano ativo, cartão e vencimento em `periodEnd`. */
async function storeWithPlan(
  credits: number,
  periodEnd: Date,
  packKey = "p80",
) {
  const s = await f.createTestStore({ credits });
  await saveAutoRenewCard({
    storeId: s.storeId,
    email: "vendedora@example.com",
    card: card(s.slug),
    statementDescriptor: "CAPRICHA",
    fallbackPackKey: packKey,
  });
  await db
    .update(autoRenewSettings)
    .set({ enabled: true, packKey, currentPeriodEnd: periodEnd })
    .where(eq(autoRenewSettings.storeId, s.storeId));
  return s;
}

async function settingsOf(storeId: string) {
  const [row] = await db
    .select()
    .from(autoRenewSettings)
    .where(eq(autoRenewSettings.storeId, storeId));
  return row;
}

async function cyclesOf(storeId: string) {
  return db
    .select()
    .from(autoRenewCycles)
    .where(eq(autoRenewCycles.storeId, storeId))
    .orderBy(autoRenewCycles.createdAt);
}

async function paymentsOf(
  storeId: string,
  source: "auto_renewal" | "subscription" | "checkout",
) {
  return db
    .select()
    .from(payments)
    .where(and(eq(payments.storeId, storeId), eq(payments.source, source)));
}

/** Abre o ciclo em `t0` e entrega o aviso (como o worker faria). */
async function notifiedAt(storeId: string, t0: Date) {
  const tick = await autoRenewTick(storeId, t0);
  expect(tick.result).toBe("notified");
  const [cycle] = await cyclesOf(storeId);
  const [s] = await db
    .select()
    .from(autoRenewSettings)
    .where(eq(autoRenewSettings.storeId, storeId));
  if (!s?.currentPeriodEnd) throw new Error("plano sem vencimento");
  const due = Math.max(s.currentPeriodEnd.getTime(), t0.getTime() + 24 * HOUR);
  await db
    .update(autoRenewCycles)
    .set({ noticeSentAt: t0, chargeAfter: new Date(due) })
    .where(eq(autoRenewCycles.id, cycle?.id ?? ""));
  return cycle;
}

describe("primeira assinatura (antes da loja)", () => {
  it("cobra o plano no cartão na hora; ao criar a loja o plano fica ativo com esse cartão", async () => {
    const user = `test-plan-${randomUUID().slice(0, 8)}`;
    users.push(user);
    const res = await startFirstSubscription({
      userId: user,
      email: `${user}@example.com`,
      packKey: "p30",
      card: card("primeira"),
      coupon: null,
      statementDescriptor: "CAPRICHA",
    });
    expect(res.status).toBe("approved");
    const [pay] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, res.paymentId));
    expect(pay).toMatchObject({
      source: "subscription",
      storeId: null,
      userId: user,
      credits: 30,
      cardLast4: "4242",
    });
    expect(pay?.providerPaymentProfileId).toBeTruthy();

    const storeId = randomUUID();
    const tag = randomUUID().slice(0, 8);
    const created = await createStoreFromPurchase({
      userId: user,
      storeId,
      store: {
        name: `Loja ${tag}`,
        slug: `plano-${tag}`,
        whatsapp: "5511988887777",
      },
    });
    expect(created.credits).toBe(30);
    const status = await getAutoRenewStatus(storeId);
    expect(status.ready).toBe(true);
    expect(status.settings).toMatchObject({
      enabled: true,
      packKey: "p30",
      cardLast4: "4242",
      providerPaymentProfileId: pay?.providerPaymentProfileId,
    });
    expect(status.settings?.currentPeriodEnd?.toISOString()).toBe(
      addOneMonth(pay?.approvedAt as Date).toISOString(),
    );
  });

  it("cupom inválido não chega a cobrar nada", async () => {
    const user = `test-plan-${randomUUID().slice(0, 8)}`;
    users.push(user);
    await expect(
      startFirstSubscription({
        userId: user,
        email: `${user}@example.com`,
        packKey: "p30",
        card: card("cupom"),
        coupon: "NAOEXISTE999",
        statementDescriptor: "CAPRICHA",
      }),
    ).rejects.toMatchObject({ code: "invalid_coupon" });
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.userId, user));
    expect(rows).toHaveLength(0);
  });
});

describe("mensalidade: aviso → vencimento → cobrança", () => {
  it("avisa 3 dias antes, cobra no vencimento uma única vez e passa o vencimento para o mês seguinte", async () => {
    const t0 = new Date();
    const periodEnd = new Date(t0.getTime() + 2 * DAY);
    const s = await storeWithPlan(12, periodEnd);
    expect((await getAutoRenewStatus(s.storeId)).ready).toBe(true);

    // Faltando mais de 72 h, nada.
    expect(
      (
        await autoRenewTick(
          s.storeId,
          new Date(periodEnd.getTime() - 73 * HOUR),
        )
      ).result,
    ).toBe("none");

    const opened = await autoRenewTick(s.storeId, t0);
    expect(opened.result).toBe("notified");
    expect(enqueued("auto_renew_notice", s.storeId)).toHaveLength(1);
    // Mesma varredura de novo: não abre outro ciclo nem repete o aviso.
    expect((await autoRenewTick(s.storeId, t0)).result).toBe("none");
    expect(enqueued("auto_renew_notice", s.storeId)).toHaveLength(1);

    // O worker entrega o aviso: a cobrança fica para o vencimento (≥ 24 h depois da entrega).
    const job = enqueued("auto_renew_notice", s.storeId)[0]?.[1] as {
      storeId: string;
      kind: "auto_renew_notice";
      autoRenewCycleId: string;
    };
    await notifySeller(job);
    const [delivered] = await cyclesOf(s.storeId);
    expect(delivered?.noticeSentAt).not.toBeNull();
    expect(delivered?.chargeAfter.getTime()).toBeGreaterThanOrEqual(
      periodEnd.getTime(),
    );

    // Um minuto antes do vencimento: ainda não.
    const early = await runAutoRenewSweep(
      new Date(periodEnd.getTime() - 60_000),
    );
    expect(early.charged).toBe(0);
    expect(await paymentsOf(s.storeId, "auto_renewal")).toHaveLength(0);

    // No vencimento: cobra, credita e os créditos que sobraram continuam.
    const due = new Date(periodEnd.getTime() + 60_000);
    const r = await runAutoRenewSweep(due);
    expect(r.charged).toBeGreaterThanOrEqual(1);
    const pays = await paymentsOf(s.storeId, "auto_renewal");
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({
      status: "approved",
      credits: 80,
      amountCents: 15990,
    });
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 92 });
    const [done] = await cyclesOf(s.storeId);
    expect(done?.status).toBe("succeeded");
    expect(enqueued("auto_renew_succeeded", s.storeId)).toHaveLength(1);
    // O vencimento anda um mês a partir do vencimento anterior (não do horário da cobrança).
    expect((await settingsOf(s.storeId))?.currentPeriodEnd?.toISOString()).toBe(
      addOneMonth(periodEnd).toISOString(),
    );

    // Depois disso, nada até perto do próximo vencimento.
    await runAutoRenewSweep(new Date(due.getTime() + HOUR));
    expect(await paymentsOf(s.storeId, "auto_renewal")).toHaveLength(1);
    expect(await cyclesOf(s.storeId)).toHaveLength(1);
  });

  it("cobra mesmo com muitos créditos sobrando (eles acumulam)", async () => {
    const s = await storeWithPlan(500, new Date(Date.now() - HOUR));
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await runAutoRenewSweep(new Date());
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 580 });
  });

  it("varreduras simultâneas cobram uma vez só", async () => {
    const s = await storeWithPlan(0, new Date(Date.now() - HOUR));
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    const now = new Date();
    const ticks = await Promise.all(
      Array.from({ length: 5 }, () => autoRenewTick(s.storeId, now)),
    );
    expect(ticks.filter((t) => t.charge !== null)).toHaveLength(1);
    expect(await paymentsOf(s.storeId, "auto_renewal")).toHaveLength(1);
  });

  it("webhook repetido não credita de novo nem anda o vencimento duas vezes", async () => {
    const end = new Date(Date.now() - HOUR);
    const s = await storeWithPlan(0, end);
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await runAutoRenewSweep(new Date());
    const [pay] = await paymentsOf(s.storeId, "auto_renewal");
    if (!pay) throw new Error("sem pagamento");
    await applyPaymentUpdate({
      paymentId: pay.id,
      status: "approved",
      providerPaymentId: pay.providerPaymentId,
      paidAmountCents: pay.amountCents,
    });
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 80 });
    expect(enqueued("auto_renew_succeeded", s.storeId)).toHaveLength(1);
    expect((await settingsOf(s.storeId))?.currentPeriodEnd?.toISOString()).toBe(
      addOneMonth(end).toISOString(),
    );
  });

  it("sem aviso entregue não cobra, mesmo vencido", async () => {
    const s = await storeWithPlan(0, new Date(Date.now() - DAY));
    await autoRenewTick(s.storeId, new Date(Date.now() - 48 * HOUR));
    const tick = await autoRenewTick(s.storeId, new Date());
    // Reenvia o aviso em vez de cobrar.
    expect(tick.result).toBe("renotified");
    expect(await paymentsOf(s.storeId, "auto_renewal")).toHaveLength(0);
  });
});

describe("não cobra quando…", () => {
  it("a vendedora cancela depois do aviso (os créditos ficam)", async () => {
    const s = await storeWithPlan(7, new Date(Date.now() - HOUR));
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await cancelPlan(s.storeId);
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "skipped",
      outcomeReason: "disabled",
    });
    await runAutoRenewSweep(new Date());
    expect(await paymentsOf(s.storeId, "auto_renewal")).toHaveLength(0);
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 7 });
    expect(await settingsOf(s.storeId)).toMatchObject({
      enabled: false,
      disabledReason: null,
    });
  });

  it("ela remove o cartão (o plano é cancelado)", async () => {
    const s = await storeWithPlan(2, new Date(Date.now() - HOUR));
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await removeAutoRenewCard(s.storeId);
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "skipped",
      outcomeReason: "no_card",
    });
    expect(await settingsOf(s.storeId)).toMatchObject({
      enabled: false,
      cardLast4: null,
    });
  });

  it("a loja foi suspensa", async () => {
    const s = await storeWithPlan(2, new Date(Date.now() - HOUR));
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await db
      .update(schema.stores)
      .set({ status: "suspended" })
      .where(eq(schema.stores.id, s.storeId));
    await runAutoRenewSweep(new Date());
    expect(await paymentsOf(s.storeId, "auto_renewal")).toHaveLength(0);
  });

  it("créditos avulsos não mexem no plano nem no vencimento", async () => {
    const end = new Date(Date.now() + 10 * DAY);
    const s = await storeWithPlan(2, end);
    const p = await createPendingPayment(s.storeId, "p30");
    await applyPaymentUpdate({
      paymentId: p.id,
      status: "approved",
      providerPaymentId: `mp-${p.id}`,
      paidAmountCents: p.amountCents,
    });
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 32 });
    expect(await settingsOf(s.storeId)).toMatchObject({ packKey: "p80" });
    expect((await settingsOf(s.storeId))?.currentPeriodEnd?.toISOString()).toBe(
      end.toISOString(),
    );
  });
});

describe("cobrança recusada", () => {
  it("encerra o ciclo, para o plano, mantém os créditos e avisa; reativar cobra na hora", async () => {
    const s = await storeWithPlan(1, new Date(Date.now() - HOUR));
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    const { charge } = await autoRenewTick(s.storeId, new Date());
    if (!charge) throw new Error("sem cobrança");
    await applyPaymentUpdate({
      paymentId: charge.payment.id,
      status: "rejected",
      providerPaymentId: "mp-recusado",
      paidAmountCents: null,
      raw: { status: "failed", status_detail: "insufficient_amount" },
    });
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "failed",
      outcomeReason: "insufficient_amount",
    });
    expect(await settingsOf(s.storeId)).toMatchObject({
      enabled: false,
      disabledReason: "charge_failed",
    });
    expect(enqueued("auto_renew_failed", s.storeId)).toHaveLength(1);
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 1 });
    // Parado: a próxima varredura não abre ciclo novo.
    expect((await autoRenewTick(s.storeId, new Date())).result).toBe("none");

    // Reativar com o mês vencido: cobra na hora e o mês recomeça.
    const before = Date.now();
    const res = await resumePlan(s.storeId);
    expect(res.status).toBe("approved");
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 81 });
    const settings = await settingsOf(s.storeId);
    expect(settings).toMatchObject({ enabled: true, disabledReason: null });
    expect(settings?.currentPeriodEnd?.getTime()).toBeGreaterThan(
      before + 27 * DAY,
    );
  });
});

describe("cancelar e reativar dentro do mês pago", () => {
  it("só religa, sem cobrar", async () => {
    const end = new Date(Date.now() + 10 * DAY);
    const s = await storeWithPlan(5, end);
    await cancelPlan(s.storeId);
    expect((await getAutoRenewStatus(s.storeId)).ready).toBe(false);
    const res = await resumePlan(s.storeId);
    expect(res.status).toBe("resumed");
    expect(await paymentsOf(s.storeId, "subscription")).toHaveLength(0);
    expect(await settingsOf(s.storeId)).toMatchObject({ enabled: true });
    expect((await settingsOf(s.storeId))?.currentPeriodEnd?.toISOString()).toBe(
      end.toISOString(),
    );
  });
});

describe("trocar de plano", () => {
  it("para um maior: cobra na hora, os créditos entram e o mês recomeça (aviso pendente cancelado)", async () => {
    const end = new Date(Date.now() + 2 * DAY);
    const s = await storeWithPlan(3, end, "p30");
    await notifiedAt(s.storeId, new Date());
    const before = Date.now();
    const res = await changePlan(s.storeId, "p400");
    expect(res).toMatchObject({ status: "approved" });
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 403 });
    const settings = await settingsOf(s.storeId);
    expect(settings).toMatchObject({ enabled: true, packKey: "p400" });
    expect(settings?.currentPeriodEnd?.getTime()).toBeGreaterThan(
      before + 27 * DAY,
    );
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "skipped",
      outcomeReason: "plan_changed",
    });
    expect(await paymentsOf(s.storeId, "subscription")).toHaveLength(1);
  });

  it("para um menor: nada é cobrado agora, vale no próximo vencimento", async () => {
    const end = new Date(Date.now() + 2 * DAY);
    const s = await storeWithPlan(3, end, "p400");
    await notifiedAt(s.storeId, new Date());
    const res = await changePlan(s.storeId, "p30");
    expect(res).toMatchObject({ status: "scheduled" });
    expect(await paymentsOf(s.storeId, "subscription")).toHaveLength(0);
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 3 });
    expect(await settingsOf(s.storeId)).toMatchObject({ packKey: "p30" });
    expect((await settingsOf(s.storeId))?.currentPeriodEnd?.toISOString()).toBe(
      end.toISOString(),
    );
    // O aviso já dado mostra o plano novo.
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "notified",
      packKey: "p30",
      credits: 30,
      amountCents: 8990,
    });
  });

  it("sem cartão não cobra", async () => {
    const s = await f.createTestStore({ credits: 0 });
    await expect(chargePlanNow(s.storeId, "p80")).rejects.toMatchObject({
      code: "card_required",
    });
  });
});
