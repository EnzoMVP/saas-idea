// Assinatura mensal (§5.5) contra o Postgres do worktree, em modo simulado (sem MERCADOPAGO_ACCESS_TOKEN):
// primeira assinatura, cobranças mensais pelo webhook (faturas), cartão recusado, subir/descer de plano,
// cancelar, assinar de novo e encerrar a loja.
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { addOneMonth, quoteUpgrade } from "@capaki/domain";
import { eq, inArray, or } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { ProviderInvoice } from "./subscription/provider";

const enqueue = vi.fn(async (..._args: unknown[]) => "job-id");
vi.mock("@capaki/queue", () => ({ enqueue }));
const {
  cancelSubscription,
  changePlan,
  closeStoreAccount,
  createStoreFromPurchase,
  getStoreSubscription,
  getUserSubscription,
  handleInvoice,
  handlePreapproval,
  listSubscriptionPayments,
  quotePlanUpgrade,
  resubscribe,
  SIMULATED_REFUSED_TOKEN,
  startFirstSubscription,
  updateSubscriptionCard,
} = await import("./index");

const db = getSystemDb();
const { payments, stores, creditLedger, subscriptions, creatorCoupons } =
  schema;

const CARD = { token: "simulado-ok", paymentMethodId: "visa", last4: "4242" };
const REFUSED = { ...CARD, token: SIMULATED_REFUSED_TOKEN };
const BACK = "http://localhost:3000/painel/comecar";
const CODE = `ASSIN${randomUUID()
  .slice(0, 6)
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, "X")}`;

const users: string[] = [];
function newUser(): string {
  const id = `test-sub-${randomUUID().slice(0, 8)}`;
  users.push(id);
  return id;
}

beforeAll(async () => {
  await db.insert(creatorCoupons).values({ code: CODE, creatorName: "Mari" });
});

beforeEach(() => {
  enqueue.mockClear();
});

afterAll(async () => {
  const owned = await db
    .select({ id: stores.id })
    .from(stores)
    .where(inArray(stores.ownerUserId, users));
  const ids = owned.map((s) => s.id);
  if (ids.length)
    await db.delete(creditLedger).where(inArray(creditLedger.storeId, ids));
  await db
    .delete(payments)
    .where(
      or(
        inArray(payments.userId, users),
        ids.length ? inArray(payments.storeId, ids) : undefined,
      ),
    );
  await db.delete(subscriptions).where(inArray(subscriptions.userId, users));
  if (ids.length) await db.delete(stores).where(inArray(stores.id, ids));
  await db.delete(creatorCoupons).where(eq(creatorCoupons.code, CODE));
});

function subscribe(
  user: string,
  packKey = "p80",
  coupon: string | null = null,
) {
  return startFirstSubscription({
    userId: user,
    email: `${user}@example.com`,
    packKey,
    card: CARD,
    coupon,
    backUrl: BACK,
  });
}

async function createStore(user: string) {
  const tag = randomUUID().slice(0, 8);
  const storeId = randomUUID();
  await createStoreFromPurchase({
    userId: user,
    storeId,
    store: {
      name: `Loja ${tag}`,
      slug: `assin-${tag}`,
      whatsapp: "5511988887777",
    },
  });
  return storeId;
}

/** Vendedora com loja e plano ativo (primeiro mês pago). */
async function sellerWithPlan(packKey = "p80") {
  const user = newUser();
  const res = await subscribe(user, packKey);
  expect(res.status).toBe("approved");
  const storeId = await createStore(user);
  const sub = await getStoreSubscription(storeId);
  if (!sub) throw new Error("sem assinatura");
  return { user, storeId, sub };
}

async function balanceOf(storeId: string) {
  const [s] = await db
    .select({ balance: stores.creditBalance })
    .from(stores)
    .where(eq(stores.id, storeId));
  return s?.balance;
}

async function subOf(id: string) {
  const [s] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, id));
  if (!s) throw new Error("assinatura sumiu");
  return s;
}

function invoice(
  preapprovalId: string,
  over: Partial<ProviderInvoice> = {},
): ProviderInvoice {
  return {
    id: `inv-${randomUUID()}`,
    preapprovalId,
    status: "processed",
    paymentId: `pay-${randomUUID()}`,
    paymentStatus: "approved",
    amountCents: 15990,
    date: new Date(),
    raw: {},
    ...over,
  };
}

const notified = (kind: string) =>
  enqueue.mock.calls.filter(
    ([name, data]) =>
      name === "notify.seller" && (data as { kind?: string })?.kind === kind,
  );

describe("primeira assinatura (antes da loja)", () => {
  it("cobra o primeiro mês, libera a loja e o plano fica ativo nela", async () => {
    const user = newUser();
    const res = await subscribe(user, "p80");
    expect(res.status).toBe("approved");
    const sub = await getUserSubscription(user);
    expect(sub).toMatchObject({
      status: "active",
      packKey: "p80",
      priceCents: 15990,
      cardLast4: "4242",
      storeId: null,
    });
    expect(sub?.mpPreapprovalId).toMatch(/^sim-/);
    const [paid] = await db
      .select()
      .from(payments)
      .where(eq(payments.subscriptionId, sub?.id ?? ""));
    expect(paid).toMatchObject({
      status: "approved",
      source: "subscription",
      credits: 80,
      storeId: null,
    });
    expect(sub?.currentPeriodEnd?.toISOString()).toBe(
      addOneMonth(paid?.approvedAt as Date).toISOString(),
    );

    const storeId = await createStore(user);
    expect(await balanceOf(storeId)).toBe(80);
    const claimed = await getStoreSubscription(storeId);
    expect(claimed?.id).toBe(sub?.id);
    expect(await getUserSubscription(user)).toBeNull();
    // Sem loja ainda, nenhum aviso de mensalidade.
    expect(notified("subscription_paid")).toHaveLength(0);
  });

  it("cupom de criadora: +10 créditos uma vez, na primeira cobrança", async () => {
    const user = newUser();
    expect((await subscribe(user, "p30", CODE)).status).toBe("approved");
    const storeId = await createStore(user);
    expect(await balanceOf(storeId)).toBe(40);
    const sub = await getStoreSubscription(storeId);
    // Segunda cobrança do mês seguinte: sem bônus.
    await handleInvoice(
      invoice(sub?.mpPreapprovalId ?? "", { amountCents: 8990 }),
      null,
    );
    expect(await balanceOf(storeId)).toBe(70);
  });

  it("cartão recusado: nada cobrado, assinatura cancelada e pode tentar de novo", async () => {
    const user = newUser();
    const res = await startFirstSubscription({
      userId: user,
      email: `${user}@example.com`,
      packKey: "p30",
      card: REFUSED,
      coupon: null,
      backUrl: BACK,
    });
    expect(res.status).toBe("rejected");
    expect(await getUserSubscription(user)).toMatchObject({
      status: "cancelled",
      cancelReason: "first_charge_failed",
    });
    await expect(createStore(user)).rejects.toMatchObject({
      code: "payment_required",
    });
    expect((await subscribe(user, "p30")).status).toBe("approved");
    expect(await balanceOf(await createStore(user))).toBe(30);
  });

  it("não deixa assinar duas vezes nem assinar de novo com loja", async () => {
    const user = newUser();
    await subscribe(user);
    await expect(subscribe(user)).rejects.toMatchObject({
      code: "charge_in_progress",
    });
    await createStore(user);
    await expect(subscribe(user)).rejects.toMatchObject({
      code: "store_exists",
    });
  });

  it("primeira cobrança recusada pelo Mercado Pago (antes da loja): cancela, sem loja", async () => {
    const user = newUser();
    const [sub] = await db
      .insert(subscriptions)
      .values({
        userId: user,
        packKey: "p30",
        priceCents: 8990,
        status: "authorized",
        mpPreapprovalId: `mp-${randomUUID()}`,
      })
      .returning();
    if (!sub?.mpPreapprovalId) throw new Error("sub");
    await handleInvoice(
      invoice(sub.mpPreapprovalId, {
        status: "recycling",
        paymentStatus: "rejected",
        amountCents: 8990,
      }),
      null,
    );
    expect(await subOf(sub.id)).toMatchObject({
      status: "cancelled",
      cancelReason: "first_charge_failed",
    });
  });
});

describe("cobranças mensais (webhook)", () => {
  it("cada fatura aprovada soma os créditos do plano; repetida não duplica", async () => {
    const { storeId, sub } = await sellerWithPlan("p80");
    const next = new Date(Date.now() + 61 * 24 * 3600 * 1000);
    const inv = invoice(sub.mpPreapprovalId ?? "");
    const first = await handleInvoice(inv, next);
    expect(first?.credited).toBe(true);
    await handleInvoice(inv, next); // webhook repetido
    expect(await balanceOf(storeId)).toBe(160);
    const s = await subOf(sub.id);
    expect(s.status).toBe("active");
    expect(s.currentPeriodEnd?.toISOString()).toBe(next.toISOString());
    expect(notified("subscription_paid")).toHaveLength(1);
    expect(
      (await listSubscriptionPayments(storeId)).filter(
        (p) => p.status === "approved",
      ),
    ).toHaveLength(2);
  });

  it("recusada: em atraso e aviso; o Mercado Pago tenta de novo e a aprovação reativa", async () => {
    const { storeId, sub } = await sellerWithPlan("p30");
    const inv = invoice(sub.mpPreapprovalId ?? "", {
      status: "recycling",
      paymentStatus: "rejected",
      amountCents: 8990,
    });
    await handleInvoice(inv, null);
    expect((await subOf(sub.id)).status).toBe("past_due");
    expect(notified("subscription_failed")).toHaveLength(1);
    expect(await balanceOf(storeId)).toBe(30); // a loja segue com o que tem
    await handleInvoice(
      { ...inv, status: "processed", paymentStatus: "approved" },
      null,
    );
    expect((await subOf(sub.id)).status).toBe("active");
    expect(await balanceOf(storeId)).toBe(60);
  });

  it("assinatura cancelada no Mercado Pago: cancelada aqui, créditos ficam", async () => {
    const { storeId, sub } = await sellerWithPlan("p30");
    await handlePreapproval({
      id: sub.mpPreapprovalId ?? "",
      status: "cancelled",
      externalReference: sub.id,
      amountCents: 8990,
      nextPaymentDate: null,
    });
    expect(await subOf(sub.id)).toMatchObject({
      status: "cancelled",
      cancelReason: "provider",
    });
    expect(await balanceOf(storeId)).toBe(30);
  });

  it("fatura de assinatura desconhecida: erro de negócio (o webhook ignora)", async () => {
    await expect(
      handleInvoice(invoice(`nao-existe-${randomUUID()}`), null),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("trocar de plano", () => {
  it("descer: vale na próxima cobrança; escolher o atual de novo desfaz", async () => {
    const { storeId, sub } = await sellerWithPlan("p80");
    const down = await changePlan({
      storeId,
      email: "x@example.com",
      packKey: "p30",
    });
    expect(down.status).toBe("scheduled");
    expect(await subOf(sub.id)).toMatchObject({
      packKey: "p80",
      nextPackKey: "p30",
      priceCents: 8990,
    });
    const kept = await changePlan({
      storeId,
      email: "x@example.com",
      packKey: "p80",
    });
    expect(kept.status).toBe("kept");
    expect(await subOf(sub.id)).toMatchObject({
      nextPackKey: null,
      priceCents: 15990,
    });

    await changePlan({ storeId, email: "x@example.com", packKey: "p30" });
    // A próxima fatura vem com o valor menor: créditos do plano novo, que vira o atual.
    await handleInvoice(
      invoice(sub.mpPreapprovalId ?? "", { amountCents: 8990 }),
      null,
    );
    expect(await balanceOf(storeId)).toBe(110);
    expect(await subOf(sub.id)).toMatchObject({
      packKey: "p30",
      nextPackKey: null,
    });
  });

  it("subir: cobra a diferença proporcional e a diferença de créditos entra já", async () => {
    const { storeId, sub } = await sellerWithPlan("p80");
    const now = new Date();
    const quote = await quotePlanUpgrade(storeId, "p400", now);
    const expected = quoteUpgrade({
      current: { credits: 80, priceCents: 15990 },
      next: { credits: 400, priceCents: 59900 },
      periodEnd: sub.currentPeriodEnd,
      now,
    });
    expect(quote).toEqual(expected);
    await expect(
      changePlan({ storeId, email: "x@example.com", packKey: "p400" }),
    ).rejects.toMatchObject({ code: "card_required" });

    const res = await changePlan({
      storeId,
      email: "x@example.com",
      packKey: "p400",
      card: CARD,
      now,
    });
    expect(res.status).toBe("approved");
    expect(await balanceOf(storeId)).toBe(400);
    expect(await subOf(sub.id)).toMatchObject({
      packKey: "p400",
      priceCents: 59900,
      amountSyncPending: false,
      nextPackKey: null,
    });
    const [up] = (await listSubscriptionPayments(storeId)).filter(
      (p) => p.source === "upgrade",
    );
    expect(up).toMatchObject({
      status: "approved",
      credits: 320,
      amountCents: expected.amountCents,
      upgradeToPackKey: "p400",
    });
    // O mês não recomeça: o vencimento continua o mesmo.
    expect((await subOf(sub.id)).currentPeriodEnd?.toISOString()).toBe(
      sub.currentPeriodEnd?.toISOString(),
    );
  });

  it("subir com cartão recusado: nada muda", async () => {
    const { storeId, sub } = await sellerWithPlan("p30");
    const res = await changePlan({
      storeId,
      email: "x@example.com",
      packKey: "p80",
      card: REFUSED,
    });
    expect(res.status).toBe("rejected");
    expect(await balanceOf(storeId)).toBe(30);
    expect(await subOf(sub.id)).toMatchObject({
      packKey: "p30",
      priceCents: 8990,
    });
  });

  it("em atraso: troca de plano pede outro cartão antes", async () => {
    const { storeId, sub } = await sellerWithPlan("p30");
    await db
      .update(subscriptions)
      .set({ status: "past_due" })
      .where(eq(subscriptions.id, sub.id));
    await expect(
      changePlan({
        storeId,
        email: "x@example.com",
        packKey: "p80",
        card: CARD,
      }),
    ).rejects.toMatchObject({ code: "card_required" });
  });

  it("trocar o cartão atualiza o final exibido", async () => {
    const { storeId, sub } = await sellerWithPlan("p30");
    await updateSubscriptionCard({
      storeId,
      card: { token: "novo", paymentMethodId: "master", last4: "5555" },
    });
    expect(await subOf(sub.id)).toMatchObject({
      cardBrand: "master",
      cardLast4: "5555",
    });
  });
});

describe("cancelar e assinar de novo", () => {
  it("cancelar: sem novas cobranças, créditos e mês pago continuam", async () => {
    const { storeId, sub, user } = await sellerWithPlan("p80");
    const cancelled = await cancelSubscription(storeId);
    expect(cancelled).toMatchObject({
      status: "cancelled",
      cancelReason: "user",
    });
    expect(await balanceOf(storeId)).toBe(80);
    await expect(cancelSubscription(storeId)).rejects.toMatchObject({
      code: "not_found",
    });

    // Dentro do mês pago: a nova assinatura só cobra no fim dele.
    const again = await resubscribe({
      storeId,
      userId: user,
      email: `${user}@example.com`,
      packKey: "p30",
      card: CARD,
      backUrl: BACK,
    });
    expect(again.status).toBe("scheduled");
    const fresh = await getStoreSubscription(storeId);
    expect(fresh?.id).not.toBe(sub.id);
    expect(fresh).toMatchObject({ status: "authorized", packKey: "p30" });
    expect(fresh?.currentPeriodEnd?.toISOString()).toBe(
      sub.currentPeriodEnd?.toISOString(),
    );
    expect(await balanceOf(storeId)).toBe(80); // nada cobrado agora
  });

  it("assinar de novo depois do mês pago: cobra na hora", async () => {
    const { storeId, sub, user } = await sellerWithPlan("p30");
    await cancelSubscription(storeId);
    await db
      .update(subscriptions)
      .set({ currentPeriodEnd: new Date(Date.now() - 1000) })
      .where(eq(subscriptions.id, sub.id));
    const res = await resubscribe({
      storeId,
      userId: user,
      email: `${user}@example.com`,
      packKey: "p80",
      card: CARD,
      backUrl: BACK,
    });
    expect(res.status).toBe("approved");
    expect(await balanceOf(storeId)).toBe(110);
    expect((await getStoreSubscription(storeId))?.status).toBe("active");
    await expect(
      resubscribe({
        storeId,
        userId: user,
        email: `${user}@example.com`,
        packKey: "p80",
        card: CARD,
        backUrl: BACK,
      }),
    ).rejects.toMatchObject({ code: "charge_in_progress" });
  });

  it("encerrar a conta cancela a assinatura", async () => {
    const { storeId, sub } = await sellerWithPlan("p30");
    await closeStoreAccount({ storeId });
    expect((await subOf(sub.id)).status).toBe("cancelled");
  });
});
