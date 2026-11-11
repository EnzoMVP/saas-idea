// Cupom de criadora (§5.4.2) contra o Postgres: +10 créditos na primeira compra, uma vez por pessoa.
import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { and, eq, inArray, or } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const {
  applyPaymentUpdate,
  checkCouponForUser,
  createStoreFromPurchase,
  isOrdersError,
  startFirstSubscription,
} = await import("./index");
const { insertPayment } = await import("./test/fixtures");

const db = getSystemDb();
const { payments, stores, creditLedger, creatorCoupons } = schema;

const tag = randomUUID()
  .slice(0, 6)
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, "X");
const CODE = `TESTE${tag}`;
const OFF = `DESLIGADO${tag}`;
const users: string[] = [];
function newUser(): string {
  const id = `test-coupon-${randomUUID().slice(0, 8)}`;
  users.push(id);
  return id;
}

beforeAll(async () => {
  await db.insert(creatorCoupons).values([
    { code: CODE, creatorName: "Mari Teste" },
    { code: OFF, creatorName: "Desligada", active: false },
  ]);
});

afterAll(async () => {
  const owned = await db
    .select({ id: stores.id })
    .from(stores)
    .where(inArray(stores.ownerUserId, users));
  const ids = owned.map((s) => s.id);
  if (ids.length) {
    await db.delete(creditLedger).where(inArray(creditLedger.storeId, ids));
  }
  await db
    .delete(payments)
    .where(
      or(
        inArray(payments.userId, users),
        ids.length ? inArray(payments.storeId, ids) : undefined,
      ),
    );
  await db
    .delete(schema.subscriptions)
    .where(inArray(schema.subscriptions.userId, users));
  if (ids.length) await db.delete(stores).where(inArray(stores.id, ids));
  await db
    .delete(creatorCoupons)
    .where(inArray(creatorCoupons.code, [CODE, OFF]));
});

const approve = (paymentId: string, amountCents: number) =>
  applyPaymentUpdate({
    paymentId,
    status: "approved",
    providerPaymentId: `mp-${paymentId}`,
    paidAmountCents: amountCents,
  });

function storeInput(userId: string) {
  const t = randomUUID().slice(0, 8);
  return {
    userId,
    storeId: randomUUID(),
    store: { name: `Loja ${t}`, slug: `cupom-${t}`, whatsapp: "5511988887777" },
  };
}

async function bonusEntries(storeId: string) {
  return db
    .select()
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.storeId, storeId),
        eq(creditLedger.kind, "coupon_bonus"),
      ),
    );
}

async function balanceOf(storeId: string) {
  const [s] = await db
    .select({ balance: stores.creditBalance })
    .from(stores)
    .where(eq(stores.id, storeId));
  return s?.balance;
}

describe("cupom de criadora", () => {
  it("vale digitado em minúsculas e mostra a criadora", async () => {
    const r = await checkCouponForUser(newUser(), CODE.toLowerCase());
    expect(r).toMatchObject({
      ok: true,
      code: CODE,
      creatorName: "Mari Teste",
    });
  });

  it("recusa cupom inexistente ou desativado", async () => {
    const user = newUser();
    expect((await checkCouponForUser(user, "NAOEXISTE123")).ok).toBe(false);
    expect((await checkCouponForUser(user, OFF)).ok).toBe(false);
    await expect(
      startFirstSubscription({
        userId: user,
        email: `${user}@example.com`,
        packKey: "p30",
        card: { token: "simulado-ok", paymentMethodId: "visa", last4: "4242" },
        coupon: "NAOEXISTE123",
        backUrl: "http://localhost:3000/painel/comecar",
      }),
    ).rejects.toSatisfy((e) => isOrdersError(e) && e.code === "invalid_coupon");
  });

  it("primeira compra com cupom: pacote + 10 de bônus ao criar a loja", async () => {
    const user = newUser();
    const p = await insertPayment({
      userId: user,
      packKey: "p30",
      coupon: { code: CODE, bonusCredits: 10 },
    });
    expect(p).toMatchObject({ couponCode: CODE, couponBonusCredits: 10 });
    await approve(p.id, p.amountCents);
    const input = storeInput(user);
    const res = await createStoreFromPurchase(input);
    expect(res.credits).toBe(p.credits + 10);
    expect(await balanceOf(input.storeId)).toBe(p.credits + 10);
    const bonus = await bonusEntries(input.storeId);
    expect(bonus).toHaveLength(1);
    expect(bonus[0]).toMatchObject({
      balanceDelta: 10,
      reason: `Cupom ${CODE}`,
    });
    // Já comprou: o cupom não vale mais para ela.
    expect(await checkCouponForUser(user, CODE)).toMatchObject({ ok: false });
  });

  it("dois pagamentos com cupom antes da loja: um bônus só", async () => {
    const user = newUser();
    const a = await insertPayment({
      userId: user,
      packKey: "p30",
      coupon: { code: CODE, bonusCredits: 10 },
    });
    const b = await insertPayment({
      userId: user,
      packKey: "p30",
      coupon: { code: CODE, bonusCredits: 10 },
    });
    await approve(a.id, a.amountCents);
    await approve(b.id, b.amountCents);
    const input = storeInput(user);
    const res = await createStoreFromPurchase(input);
    expect(res.credits).toBe(a.credits + b.credits + 10);
    expect(await bonusEntries(input.storeId)).toHaveLength(1);
  });

  it("pagamento com cupom aprovado depois de a loja existir: bônus pelo webhook, uma vez", async () => {
    const user = newUser();
    const first = await insertPayment({ userId: user, packKey: "p30" });
    const withCoupon = await insertPayment({
      userId: user,
      packKey: "p30",
      coupon: { code: CODE, bonusCredits: 10 },
    });
    await approve(first.id, first.amountCents);
    const input = storeInput(user);
    await createStoreFromPurchase(input);
    expect(await bonusEntries(input.storeId)).toHaveLength(0);
    await approve(withCoupon.id, withCoupon.amountCents);
    await approve(withCoupon.id, withCoupon.amountCents); // webhook repetido
    expect(await bonusEntries(input.storeId)).toHaveLength(1);
    expect(await balanceOf(input.storeId)).toBe(
      first.credits + withCoupon.credits + 10,
    );
  });

  it("compra normal da loja (sem cupom) não dá bônus", async () => {
    const user = newUser();
    const p = await insertPayment({ userId: user, packKey: "p30" });
    await approve(p.id, p.amountCents);
    const input = storeInput(user);
    await createStoreFromPurchase(input);
    const again = await insertPayment({
      storeId: input.storeId,
      packKey: "p30",
    });
    await approve(again.id, again.amountCents);
    expect(await bonusEntries(input.storeId)).toHaveLength(0);
  });
});
