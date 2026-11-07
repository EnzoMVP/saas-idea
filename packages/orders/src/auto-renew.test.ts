// Renovação automática (§5.5) contra o Postgres do worktree. Provedor em modo simulado (sem token do
// Mercado Pago): cartão "simulado" e cobrança aprovada na hora.
import { getSystemDb, schema } from "@capaki/db";
import { and, eq } from "drizzle-orm";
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
  createPendingPayment,
  getAutoRenewStatus,
  removeAutoRenewCard,
  runAutoRenewSweep,
  saveAutoRenewCard,
  setAutoRenewEnabled,
  setAutoRenewPack,
} = await import("./index");
const { notifySeller } = await import("./notify");
const f = await import("./test/fixtures");

const db = getSystemDb();
const { autoRenewCycles, autoRenewSettings, payments } = schema;
const HOUR = 60 * 60 * 1000;

const savedToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
beforeAll(() => {
  delete process.env.MERCADOPAGO_ACCESS_TOKEN;
});
afterAll(async () => {
  if (savedToken !== undefined)
    process.env.MERCADOPAGO_ACCESS_TOKEN = savedToken;
  await f.dropTestStores();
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

async function storeWithCard(credits: number, packKey = "p80") {
  const s = await f.createTestStore({ credits });
  await setAutoRenewPack(s.storeId, packKey);
  await saveAutoRenewCard({
    storeId: s.storeId,
    email: "vendedora@example.com",
    card: {
      token: `tok-${s.slug}`,
      paymentMethodId: "visa",
      paymentTypeId: "credit_card",
      last4: "4242",
    },
    statementDescriptor: "CAPRICHA",
    fallbackPackKey: packKey,
  });
  return s;
}

async function cyclesOf(storeId: string) {
  return db
    .select()
    .from(autoRenewCycles)
    .where(eq(autoRenewCycles.storeId, storeId))
    .orderBy(autoRenewCycles.createdAt);
}

async function renewalPayments(storeId: string) {
  return db
    .select()
    .from(payments)
    .where(
      and(eq(payments.storeId, storeId), eq(payments.source, "auto_renewal")),
    );
}

/** Abre o ciclo em `t0` e entrega o aviso (como o worker faria). */
async function notifiedAt(storeId: string, t0: Date) {
  const tick = await autoRenewTick(storeId, t0);
  expect(tick.result).toBe("notified");
  const [cycle] = await cyclesOf(storeId);
  await db
    .update(autoRenewCycles)
    .set({ noticeSentAt: t0, chargeAfter: new Date(t0.getTime() + 24 * HOUR) })
    .where(eq(autoRenewCycles.id, cycle?.id ?? ""));
  return cycle;
}

describe("opção no checkout (primeira compra)", () => {
  it("compra aprovada com a opção marcada liga a renovação com o pacote comprado", async () => {
    const s = await f.createTestStore();
    expect((await getAutoRenewStatus(s.storeId)).approvedPurchases).toBe(0);
    const p = await createPendingPayment(s.storeId, "p80", true);
    expect(p.autoRenewOptIn).toBe(true);
    await applyPaymentUpdate({
      paymentId: p.id,
      status: "approved",
      providerPaymentId: `mp-${p.id}`,
      paidAmountCents: p.amountCents,
    });
    const status = await getAutoRenewStatus(s.storeId);
    expect(status.settings).toMatchObject({ enabled: true, packKey: "p80" });
    expect(status.approvedPurchases).toBe(1);
    // Sem cartão ainda: não está pronta e a varredura não faz nada.
    expect(status.ready).toBe(false);
  });

  it("desmarcada não liga; e a escolha feita no painel prevalece", async () => {
    const s = await f.createTestStore();
    const p = await createPendingPayment(s.storeId, "p30", false);
    await applyPaymentUpdate({
      paymentId: p.id,
      status: "approved",
      providerPaymentId: `mp-${p.id}`,
      paidAmountCents: p.amountCents,
    });
    expect((await getAutoRenewStatus(s.storeId)).settings).toBeNull();

    const s2 = await f.createTestStore();
    await setAutoRenewEnabled(s2.storeId, false, "p400");
    const p2 = await createPendingPayment(s2.storeId, "p80", true);
    await applyPaymentUpdate({
      paymentId: p2.id,
      status: "approved",
      providerPaymentId: `mp-${p2.id}`,
      paidAmountCents: p2.amountCents,
    });
    expect((await getAutoRenewStatus(s2.storeId)).settings).toMatchObject({
      enabled: false,
      packKey: "p400",
    });
  });
});

describe("ciclo completo: aviso → 24 h → cobrança", () => {
  it("avisa uma vez, espera 24 h do aviso entregue e cobra uma única vez", async () => {
    const s = await storeWithCard(3);
    const t0 = new Date();
    expect((await getAutoRenewStatus(s.storeId)).ready).toBe(true);

    const opened = await autoRenewTick(s.storeId, t0);
    expect(opened.result).toBe("notified");
    expect(enqueued("auto_renew_notice", s.storeId)).toHaveLength(1);
    // Mesma varredura de novo: não abre outro ciclo nem repete o aviso.
    expect((await autoRenewTick(s.storeId, t0)).result).toBe("none");
    expect(enqueued("auto_renew_notice", s.storeId)).toHaveLength(1);

    // O worker entrega o aviso: a cobrança fica para 24 h depois da entrega.
    const [cycle] = await cyclesOf(s.storeId);
    const job = enqueued("auto_renew_notice", s.storeId)[0]?.[1] as {
      storeId: string;
      kind: "auto_renew_notice";
      autoRenewCycleId: string;
    };
    expect(job.autoRenewCycleId).toBe(cycle?.id);
    await notifySeller(job);
    const [delivered] = await cyclesOf(s.storeId);
    expect(delivered?.noticeSentAt).not.toBeNull();
    const sent = delivered?.noticeSentAt as Date;
    expect(delivered?.chargeAfter.getTime()).toBeGreaterThanOrEqual(
      sent.getTime() + 24 * HOUR,
    );

    // 23 h depois: ainda não.
    const early = await runAutoRenewSweep(new Date(sent.getTime() + 23 * HOUR));
    expect(early.charged).toBe(0);
    expect(await renewalPayments(s.storeId)).toHaveLength(0);

    // 24 h depois: cobra e credita.
    const due = new Date(sent.getTime() + 24 * HOUR + 60_000);
    const r = await runAutoRenewSweep(due);
    expect(r.charged).toBeGreaterThanOrEqual(1);
    const pays = await renewalPayments(s.storeId);
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({
      status: "approved",
      credits: 80,
      amountCents: 15990,
    });
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 83 });
    const purchase = (await f.ledgerOf(s.storeId)).filter(
      (e) => e.kind === "purchase",
    );
    expect(purchase).toHaveLength(1);
    expect(purchase[0]?.paymentId).toBe(pays[0]?.id);
    const [done] = await cyclesOf(s.storeId);
    expect(done?.status).toBe("succeeded");
    expect(enqueued("auto_renew_succeeded", s.storeId)).toHaveLength(1);

    // Saldo recuperado: nada mais acontece.
    await runAutoRenewSweep(new Date(due.getTime() + HOUR));
    expect(await renewalPayments(s.storeId)).toHaveLength(1);
    expect(await cyclesOf(s.storeId)).toHaveLength(1);
  });

  it("varreduras simultâneas cobram uma vez só", async () => {
    const s = await storeWithCard(0);
    const t0 = new Date(Date.now() - 30 * HOUR);
    await notifiedAt(s.storeId, t0);
    const now = new Date();
    const ticks = await Promise.all(
      Array.from({ length: 5 }, () => autoRenewTick(s.storeId, now)),
    );
    expect(ticks.filter((t) => t.charge !== null)).toHaveLength(1);
    expect(await renewalPayments(s.storeId)).toHaveLength(1);
  });

  it("webhook repetido não credita de novo", async () => {
    const s = await storeWithCard(0);
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await runAutoRenewSweep(new Date());
    const [pay] = await renewalPayments(s.storeId);
    if (!pay) throw new Error("sem pagamento");
    await applyPaymentUpdate({
      paymentId: pay.id,
      status: "approved",
      providerPaymentId: pay.providerPaymentId,
      paidAmountCents: pay.amountCents,
    });
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 80 });
    expect(enqueued("auto_renew_succeeded", s.storeId)).toHaveLength(1);
  });

  it("sem aviso entregue não cobra, mesmo vencido", async () => {
    const s = await storeWithCard(0);
    await autoRenewTick(s.storeId, new Date(Date.now() - 48 * HOUR));
    const tick = await autoRenewTick(s.storeId, new Date());
    // Reenvia o aviso em vez de cobrar.
    expect(tick.result).toBe("renotified");
    expect(await renewalPayments(s.storeId)).toHaveLength(0);
  });
});

describe("não cobra quando…", () => {
  it("a vendedora desliga depois do aviso", async () => {
    const s = await storeWithCard(2);
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await setAutoRenewEnabled(s.storeId, false);
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "skipped",
      outcomeReason: "disabled",
    });
    await runAutoRenewSweep(new Date());
    expect(await renewalPayments(s.storeId)).toHaveLength(0);
  });

  it("ela remove o cartão", async () => {
    const s = await storeWithCard(2);
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await removeAutoRenewCard(s.storeId);
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "skipped",
      outcomeReason: "no_card",
    });
    const status = await getAutoRenewStatus(s.storeId);
    expect(status.settings).toMatchObject({ enabled: false, cardLast4: null });
  });

  it("o saldo subiu antes da cobrança (comprou um pacote na mão)", async () => {
    const s = await storeWithCard(2);
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    const p = await createPendingPayment(s.storeId, "p30");
    await applyPaymentUpdate({
      paymentId: p.id,
      status: "approved",
      providerPaymentId: `mp-${p.id}`,
      paidAmountCents: p.amountCents,
    });
    await runAutoRenewSweep(new Date());
    const [cycle] = await cyclesOf(s.storeId);
    expect(cycle).toMatchObject({
      status: "skipped",
      outcomeReason: "balance_recovered",
    });
    expect(await renewalPayments(s.storeId)).toHaveLength(0);
  });

  it("a loja foi suspensa", async () => {
    const s = await storeWithCard(2);
    await notifiedAt(s.storeId, new Date(Date.now() - 30 * HOUR));
    await db
      .update(schema.stores)
      .set({ status: "suspended" })
      .where(eq(schema.stores.id, s.storeId));
    await runAutoRenewSweep(new Date());
    expect(await renewalPayments(s.storeId)).toHaveLength(0);
  });
});

describe("cobrança recusada", () => {
  it("encerra o ciclo, desliga a renovação e avisa", async () => {
    const s = await storeWithCard(1);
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
    const [settings] = await db
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, s.storeId));
    expect(settings).toMatchObject({
      enabled: false,
      disabledReason: "charge_failed",
    });
    expect(enqueued("auto_renew_failed", s.storeId)).toHaveLength(1);
    expect(await f.storeCredits(s.storeId)).toMatchObject({ balance: 1 });
    // Desligada: a próxima varredura não abre ciclo novo.
    expect((await autoRenewTick(s.storeId, new Date())).result).toBe("none");
  });
});
