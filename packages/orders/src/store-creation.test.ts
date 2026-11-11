// Loja só depois do pacote pago (§5.4.1), contra o Postgres do worktree: idempotência do webhook,
// criar loja duas vezes, dois pagamentos e corrida webhook × criação.
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { addOneMonth } from "@capaki/domain";
import { eq, inArray, or } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const {
  applyPaymentUpdate,
  createStoreFromPurchase,
  createUserSubscriptionPayment,
  getUnclaimedPayment,
  listUnclaimedPayments,
} = await import("./index");

/** Cartão já cadastrado no Mercado Pago (simulado) da primeira assinatura. */
const CARD = {
  providerCustomerId: "simulado-cliente",
  providerPaymentProfileId: "simulado-perfil",
  cardBrand: "visa",
  cardLast4: "4242",
};

const db = getSystemDb();
const { payments, stores, creditLedger, autoRenewSettings } = schema;

const users: string[] = [];
function newUser(): string {
  const id = `test-buyer-${randomUUID().slice(0, 8)}`;
  users.push(id);
  return id;
}

afterAll(async () => {
  const owned = await db
    .select({ id: stores.id })
    .from(stores)
    .where(inArray(stores.ownerUserId, users));
  const ids = owned.map((s) => s.id);
  if (ids.length) {
    await db.delete(creditLedger).where(inArray(creditLedger.storeId, ids));
    await db
      .delete(autoRenewSettings)
      .where(inArray(autoRenewSettings.storeId, ids));
  }
  await db
    .delete(payments)
    .where(
      or(
        inArray(payments.userId, users),
        ids.length ? inArray(payments.storeId, ids) : undefined,
      ),
    );
  if (ids.length) await db.delete(stores).where(inArray(stores.id, ids));
});

function approve(paymentId: string, amountCents: number) {
  return applyPaymentUpdate({
    paymentId,
    status: "approved",
    providerPaymentId: `mp-${paymentId}`,
    paidAmountCents: amountCents,
  });
}

function storeInput(userId: string) {
  const tag = randomUUID().slice(0, 8);
  return {
    userId,
    storeId: randomUUID(),
    store: {
      name: `Loja ${tag}`,
      slug: `compra-${tag}`,
      whatsapp: "5511988887777",
    },
  };
}

async function balanceOf(storeId: string) {
  const [s] = await db
    .select({ balance: stores.creditBalance })
    .from(stores)
    .where(eq(stores.id, storeId));
  return s?.balance;
}

async function purchasesOf(storeId: string) {
  return db
    .select()
    .from(creditLedger)
    .where(eq(creditLedger.storeId, storeId));
}

describe("criar loja sem pagamento", () => {
  it("é recusado sem compra nenhuma", async () => {
    const user = newUser();
    await expect(
      createStoreFromPurchase(storeInput(user)),
    ).rejects.toMatchObject({ code: "payment_required" });
    const [s] = await db
      .select()
      .from(stores)
      .where(eq(stores.ownerUserId, user));
    expect(s).toBeUndefined();
  });

  it("é recusado com pagamento pendente ou recusado", async () => {
    const user = newUser();
    const p = await createUserSubscriptionPayment(user, "p80", CARD);
    expect(p.storeId).toBeNull();
    expect(p.userId).toBe(user);
    await expect(
      createStoreFromPurchase(storeInput(user)),
    ).rejects.toMatchObject({ code: "payment_required" });
    await applyPaymentUpdate({
      paymentId: p.id,
      status: "rejected",
      providerPaymentId: null,
      paidAmountCents: null,
    });
    await expect(
      createStoreFromPurchase(storeInput(user)),
    ).rejects.toMatchObject({ code: "payment_required" });
  });

  it("estornado não libera a loja", async () => {
    const user = newUser();
    const p = await createUserSubscriptionPayment(user, "p30", CARD);
    await approve(p.id, p.amountCents);
    await applyPaymentUpdate({
      paymentId: p.id,
      status: "refunded",
      providerPaymentId: null,
      paidAmountCents: null,
    });
    await expect(
      createStoreFromPurchase(storeInput(user)),
    ).rejects.toMatchObject({ code: "payment_required" });
  });
});

describe("compra antes da loja", () => {
  it("webhook repetido: aprova uma vez, sem crédito até a loja existir", async () => {
    const user = newUser();
    const p = await createUserSubscriptionPayment(user, "p80", CARD);
    const first = await approve(p.id, p.amountCents);
    expect(first).toMatchObject({ credited: false, awaitingStore: true });
    expect(first.payment.status).toBe("approved");
    const again = await approve(p.id, p.amountCents);
    expect(again.credited).toBe(false);
    const ledger = await db
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.paymentId, p.id));
    expect(ledger).toHaveLength(0);

    const input = storeInput(user);
    const res = await createStoreFromPurchase(input);
    expect(res.credits).toBe(80);
    expect(await balanceOf(input.storeId)).toBe(80);
    // Webhook chegando de novo depois da loja: não duplica.
    const late = await approve(p.id, p.amountCents);
    expect(late.credited).toBe(false);
    expect(await balanceOf(input.storeId)).toBe(80);
    const entries = await purchasesOf(input.storeId);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: "purchase", paymentId: p.id });
    // O plano mensal fica ativo na loja nova, com o cartão da assinatura e vencimento um mês depois do pagamento.
    const [settings] = await db
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, input.storeId));
    expect(settings).toMatchObject({
      enabled: true,
      packKey: "p80",
      providerCustomerId: CARD.providerCustomerId,
      providerPaymentProfileId: CARD.providerPaymentProfileId,
      cardLast4: "4242",
    });
    const paidAt = first.payment.approvedAt as Date;
    expect(settings?.currentPeriodEnd?.toISOString()).toBe(
      addOneMonth(paidAt).toISOString(),
    );
    // O pagamento deixou de ser "sem loja".
    expect(await listUnclaimedPayments(user)).toHaveLength(0);
    expect(await getUnclaimedPayment(user, p.id)).toBeNull();
  });

  it("criar a loja duas vezes: a segunda é recusada e o crédito não duplica", async () => {
    const user = newUser();
    const p = await createUserSubscriptionPayment(user, "p30", CARD);
    await approve(p.id, p.amountCents);
    const input = storeInput(user);
    await createStoreFromPurchase(input);
    await expect(
      createStoreFromPurchase(storeInput(user)),
    ).rejects.toMatchObject({ code: "payment_required" });
    expect(await balanceOf(input.storeId)).toBe(30);
    const owned = await db
      .select()
      .from(stores)
      .where(eq(stores.ownerUserId, user));
    expect(owned).toHaveLength(1);
  });

  it("criar a loja duas vezes ao mesmo tempo: uma loja só, crédito uma vez", async () => {
    const user = newUser();
    const p = await createUserSubscriptionPayment(user, "p80", CARD);
    await approve(p.id, p.amountCents);
    const results = await Promise.allSettled([
      createStoreFromPurchase(storeInput(user)),
      createStoreFromPurchase(storeInput(user)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const owned = await db
      .select()
      .from(stores)
      .where(eq(stores.ownerUserId, user));
    expect(owned).toHaveLength(1);
    expect(owned[0]?.creditBalance).toBe(80);
  });

  it("segunda compra com a usuária já tendo loja (corrida): store_exists", async () => {
    const user = newUser();
    const p1 = await createUserSubscriptionPayment(user, "p30", CARD);
    await approve(p1.id, p1.amountCents);
    await createStoreFromPurchase(storeInput(user));
    // Pagamento sem loja criado depois (não deveria acontecer pela UI): não cria segunda loja.
    const p2 = await createUserSubscriptionPayment(user, "p30", CARD);
    await approve(p2.id, p2.amountCents);
    await expect(
      createStoreFromPurchase(storeInput(user)),
    ).rejects.toMatchObject({ code: "store_exists" });
    // E o pagamento segue sem loja (não perdido) para o suporte resolver.
    expect((await listUnclaimedPayments(user)).map((x) => x.id)).toEqual([
      p2.id,
    ]);
  });

  it("dois pagamentos aprovados: os dois entram na loja", async () => {
    const user = newUser();
    const a = await createUserSubscriptionPayment(user, "p30", CARD);
    const b = await createUserSubscriptionPayment(user, "p80", CARD);
    await approve(a.id, a.amountCents);
    await approve(b.id, b.amountCents);
    const input = storeInput(user);
    const res = await createStoreFromPurchase(input);
    expect(res.credits).toBe(110);
    expect(await balanceOf(input.storeId)).toBe(110);
    expect(await purchasesOf(input.storeId)).toHaveLength(2);
  });

  it("um aprovado e outro pendente: o pendente entra pela loja quando o webhook chegar", async () => {
    const user = newUser();
    const a = await createUserSubscriptionPayment(user, "p30", CARD);
    const b = await createUserSubscriptionPayment(user, "p80", CARD);
    await approve(a.id, a.amountCents);
    const input = storeInput(user);
    const res = await createStoreFromPurchase(input);
    expect(res.credits).toBe(30);
    expect(res.claimedPaymentIds.sort()).toEqual([a.id, b.id].sort());
    const late = await approve(b.id, b.amountCents);
    expect(late.credited).toBe(true);
    expect(late.payment.storeId).toBe(input.storeId);
    expect(await balanceOf(input.storeId)).toBe(110);
    await approve(b.id, b.amountCents);
    expect(await balanceOf(input.storeId)).toBe(110);
  });

  it("webhook e criação da loja ao mesmo tempo: crédito exatamente uma vez", async () => {
    for (let i = 0; i < 5; i++) {
      const user = newUser();
      const a = await createUserSubscriptionPayment(user, "p30", CARD);
      const b = await createUserSubscriptionPayment(user, "p80", CARD);
      await approve(a.id, a.amountCents);
      const input = storeInput(user);
      await Promise.allSettled([
        createStoreFromPurchase(input),
        approve(b.id, b.amountCents),
        approve(b.id, b.amountCents),
      ]);
      expect(await balanceOf(input.storeId)).toBe(110);
      const entries = await purchasesOf(input.storeId);
      expect(entries.map((e) => e.paymentId).sort()).toEqual(
        [a.id, b.id].sort(),
      );
    }
  });

  it("a usuária só enxerga os próprios pagamentos sem loja (RLS)", async () => {
    const ana = newUser();
    const bia = newUser();
    const p = await createUserSubscriptionPayment(ana, "p30", CARD);
    expect(await getUnclaimedPayment(bia, p.id)).toBeNull();
    expect(await listUnclaimedPayments(bia)).toHaveLength(0);
    expect((await getUnclaimedPayment(ana, p.id))?.id).toBe(p.id);
  });
});
