// Integração (Postgres + armazenamento do worktree): dados da cliente, exportação e encerramento de conta (§7).
import { getSystemDb, schema } from "@capaki/db";
import {
  addDays,
  CUSTOMER_DATA_ERASED_NOTE,
  normalizeWhatsapp,
} from "@capaki/domain";
import {
  deletePrefix,
  ensureBucket,
  keys,
  objectExists,
  putObject,
} from "@capaki/storage";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TestStore } from "./test/fixtures";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const { enqueue } = await import("@capaki/queue");
const {
  changeOrderStatus,
  closeStoreAccount,
  deleteClosedStores,
  deleteStoreCompletely,
  eraseCustomerDataByWhatsapp,
  eraseOrderCustomerData,
  loadOrdersForExport,
  exportOrdersCsv,
  placeOrder,
  reopenStoreAccount,
  storeFilesPrefix,
} = await import("./index");
const f = await import("./test/fixtures");

const db = getSystemDb();
const ctx = {
  ip: "203.0.113.50",
  appUrl: "https://capaki.test",
  ipHashSalt: "sal",
};
const hasS3 = Boolean(process.env.S3_BUCKET);

afterAll(() => f.dropTestStores());
beforeEach(() => vi.mocked(enqueue).mockClear());

async function order(s: TestStore, phone: string, name = "Ana Clara") {
  const { result } = await placeOrder(
    {
      storeSlug: s.slug,
      items: [f.cartItem(s)],
      customerName: name,
      customerWhatsapp: phone,
    },
    { ...ctx, ip: `198.51.100.${Math.floor(Math.random() * 250)}` },
  );
  if (!result.ok) throw new Error(`pedido recusado: ${result.message}`);
  return result.orderId;
}

async function eventsOf(orderId: string) {
  return db
    .select()
    .from(schema.orderEvents)
    .where(eq(schema.orderEvents.orderId, orderId))
    .orderBy(schema.orderEvents.createdAt);
}

describe("dados da cliente", () => {
  it("apaga nome, WhatsApp e hash do IP de um pedido e mantém o resto", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const phone = f.nextPhone();
    const id = await order(s, phone);
    const other = await order(s, phone);
    const before = await f.orderStatus(id);
    expect(before.customerIpHash).not.toBeNull();

    const res = await eraseOrderCustomerData({
      storeId: s.storeId,
      orderId: id,
      scope: "order",
      actorUserId: "seller-1",
    });
    expect(res.erasedOrderIds).toEqual([id]);
    const after = await f.orderStatus(id);
    expect(after).toMatchObject({
      customerName: null,
      customerWhatsapp: null,
      customerIpHash: null,
      status: before.status,
      totalCents: before.totalCents,
      number: before.number,
      submittedAt: before.submittedAt,
    });
    const items = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, id));
    expect(items).toHaveLength(1);
    // O outro pedido do mesmo número não muda.
    expect((await f.orderStatus(other)).customerName).toBe("Ana Clara");

    const events = await eventsOf(id);
    const last = events.at(-1);
    expect(last).toMatchObject({
      fromStatus: before.status,
      toStatus: before.status,
      actor: "seller-1",
      note: CUSTOMER_DATA_ERASED_NOTE,
    });
    expect(JSON.stringify(events)).not.toContain("Ana Clara");
  });

  it("é idempotente: apagar de novo não grava outro evento", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const id = await order(s, f.nextPhone());
    const input = {
      storeId: s.storeId,
      orderId: id,
      scope: "order" as const,
      actorUserId: "seller-1",
    };
    await eraseOrderCustomerData(input);
    const n = (await eventsOf(id)).length;
    const again = await eraseOrderCustomerData(input);
    expect(again.erasedOrderIds).toEqual([]);
    expect(await eventsOf(id)).toHaveLength(n);
  });

  it("apaga todos os pedidos do mesmo WhatsApp na loja, e só nela", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const t = await f.createTestStore({ credits: 10 });
    const phone = f.nextPhone();
    const a = await order(s, phone);
    const b = await order(s, phone, "Ana C.");
    const c = await order(s, f.nextPhone(), "Outra Pessoa");
    const elsewhere = await order(t, phone);

    const res = await eraseOrderCustomerData({
      storeId: s.storeId,
      orderId: a,
      scope: "same_whatsapp",
      actorUserId: "seller-1",
    });
    expect(res.erasedOrderIds.sort()).toEqual([a, b].sort());
    expect((await f.orderStatus(b)).customerWhatsapp).toBeNull();
    expect((await f.orderStatus(c)).customerName).toBe("Outra Pessoa");
    expect((await f.orderStatus(elsewhere)).customerWhatsapp).toBe(
      normalizeWhatsapp(phone),
    );
  });

  it("pelo número digitado em qualquer formato", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const phone = f.nextPhone();
    const a = await order(s, phone);
    const b = await order(s, phone);
    const digits = normalizeWhatsapp(phone)?.slice(2) ?? "";
    const typed = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
    const res = await eraseCustomerDataByWhatsapp({
      storeId: s.storeId,
      whatsapp: typed,
      actorUserId: "seller-1",
    });
    expect(res.erasedOrderIds.sort()).toEqual([a, b].sort());
    await expect(
      eraseCustomerDataByWhatsapp({
        storeId: s.storeId,
        whatsapp: "123",
        actorUserId: "seller-1",
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("pedido de outra loja não é encontrado (RLS)", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const t = await f.createTestStore({ credits: 10 });
    const id = await order(t, f.nextPhone());
    await expect(
      eraseOrderCustomerData({
        storeId: s.storeId,
        orderId: id,
        scope: "order",
        actorUserId: "seller-1",
      }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect((await f.orderStatus(id)).customerName).toBe("Ana Clara");
  });

  it("refaz o PDF de pedido aprovado (a legenda tinha o nome)", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const id = await order(s, f.nextPhone());
    await changeOrderStatus({
      storeId: s.storeId,
      orderId: id,
      to: "approved",
      actorUserId: "seller-1",
    });
    await db
      .update(schema.orders)
      .set({ pdfKey: keys.orderPdf(s.storeId, id, 1) })
      .where(eq(schema.orders.id, id));
    vi.mocked(enqueue).mockClear();
    const res = await eraseOrderCustomerData({
      storeId: s.storeId,
      orderId: id,
      scope: "order",
      actorUserId: "seller-1",
    });
    expect(res.jobs).toEqual([
      { name: "order.render-pdf", data: { storeId: s.storeId, orderId: id } },
    ]);
    expect(enqueue).toHaveBeenCalledWith("order.render-pdf", {
      storeId: s.storeId,
      orderId: id,
    });
  });
});

describe("exportação em planilha", () => {
  it("traz todos os pedidos da loja em ordem, com itens e textos", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const t = await f.createTestStore({ credits: 10 });
    await order(s, f.nextPhone(), "Primeira");
    await order(s, f.nextPhone(), "Segunda");
    await order(t, f.nextPhone(), "De outra loja");
    const list = await loadOrdersForExport(s.storeId);
    expect(list.map((o) => o.customerName)).toEqual(["Primeira", "Segunda"]);
    expect(list[0]?.items[0]).toMatchObject({
      productName: "Agenda 2027",
      quantity: 1,
      texts: ["Ana Clara"],
    });
    const csv = await exportOrdersCsv(s.storeId);
    expect(csv.startsWith("﻿Pedido;")).toBe(true);
    expect(csv).toContain("Primeira");
    expect(csv).not.toContain("De outra loja");
  });
});

describe("encerramento da conta", () => {
  it("encerra (loja fora do ar, recusa pedidos) e reabre dentro dos 30 dias", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const now = new Date();
    const closure = await closeStoreAccount({ storeId: s.storeId, now });
    expect(closure.deletionDueAt.getTime()).toBe(addDays(now, 30).getTime());
    await expect(
      closeStoreAccount({ storeId: s.storeId, now }),
    ).rejects.toMatchObject({ code: "invalid_input" });

    const { result } = await placeOrder(
      {
        storeSlug: s.slug,
        items: [f.cartItem(s)],
        customerName: "Ana",
        customerWhatsapp: f.nextPhone(),
      },
      ctx,
    );
    expect(result).toMatchObject({ ok: false, error: "store_unavailable" });

    await reopenStoreAccount({ storeId: s.storeId, now: addDays(now, 29) });
    const [row] = await db
      .select({ closedAt: schema.stores.closedAt })
      .from(schema.stores)
      .where(eq(schema.stores.id, s.storeId));
    expect(row?.closedAt).toBeNull();
    await expect(order(s, f.nextPhone())).resolves.toBeTruthy();
    await expect(
      reopenStoreAccount({ storeId: s.storeId }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("não reabre depois dos 30 dias", async () => {
    const s = await f.createTestStore();
    const now = new Date();
    await closeStoreAccount({ storeId: s.storeId, now });
    await expect(
      reopenStoreAccount({ storeId: s.storeId, now: addDays(now, 30) }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe.skipIf(!hasS3)("exclusão da conta encerrada", () => {
  async function ownerOf(s: TestStore, role = "user") {
    const [store] = await db
      .select({ ownerUserId: schema.stores.ownerUserId })
      .from(schema.stores)
      .where(eq(schema.stores.id, s.storeId));
    const id = store?.ownerUserId ?? "";
    await db.insert(schema.user).values({
      id,
      name: "Vendedora Teste",
      email: `${id}@example.com`,
      role,
    });
    await db.insert(schema.session).values({
      id: `${id}-s`,
      userId: id,
      token: `${id}-token`,
      expiresAt: addDays(new Date(), 30),
    });
    return id;
  }

  async function storeExists(storeId: string) {
    const rows = await db
      .select({ id: schema.stores.id })
      .from(schema.stores)
      .where(eq(schema.stores.id, storeId));
    return rows.length > 0;
  }

  async function userExists(id: string) {
    const rows = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.id, id));
    return rows.length > 0;
  }

  it("apaga só as lojas vencidas: arquivos, banco em cascata e usuária; guarda as compras", async () => {
    await ensureBucket();
    const now = new Date();
    const due = await f.createTestStore({ credits: 10 });
    const recent = await f.createTestStore({ credits: 10 });
    const open = await f.createTestStore({ credits: 10 });
    const dueOwner = await ownerOf(due);
    const recentOwner = await ownerOf(recent);
    const orderId = await order(due, f.nextPhone());
    const [paid] = await db
      .insert(schema.payments)
      .values({
        storeId: due.storeId,
        packKey: "p100",
        credits: 100,
        amountCents: 9900,
        providerPaymentId: `mp-${due.storeId}`,
        status: "approved",
        approvedAt: now,
      })
      .returning();
    await db.insert(schema.payments).values({
      storeId: due.storeId,
      packKey: "p30",
      credits: 30,
      amountCents: 6000,
      status: "pending",
    });

    const files = [
      keys.artWeb(due.storeId, "arte-1"),
      keys.orderPdf(due.storeId, orderId, 1),
      keys.font(due.storeId, "fonte-1", "ttf"),
      keys.avatar(due.storeId, "webp"),
    ];
    for (const k of files)
      await putObject(k, new Uint8Array([1]), "image/webp");
    const keepKey = keys.artWeb(recent.storeId, "arte-1");
    const keepOpen = keys.artWeb(open.storeId, "arte-1");
    await putObject(keepKey, new Uint8Array([1]), "image/webp");
    await putObject(keepOpen, new Uint8Array([1]), "image/webp");

    await closeStoreAccount({ storeId: due.storeId, now: addDays(now, -31) });
    await closeStoreAccount({
      storeId: recent.storeId,
      now: addDays(now, -29),
    });

    const res = await deleteClosedStores(now);
    const mine = res.stores.find((d) => d.storeId === due.storeId);
    expect(mine).toMatchObject({
      objects: files.length,
      archivedPayments: 1,
      userDeleted: true,
    });
    expect(res.stores.map((d) => d.storeId)).not.toContain(recent.storeId);

    expect(await storeExists(due.storeId)).toBe(false);
    expect(await storeExists(recent.storeId)).toBe(true);
    expect(await storeExists(open.storeId)).toBe(true);
    for (const k of files) expect(await objectExists(k)).toBe(false);
    expect(await objectExists(keepKey)).toBe(true);
    expect(await objectExists(keepOpen)).toBe(true);
    // Cascata: pedidos, itens e eventos foram junto.
    expect(
      await db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.storeId, due.storeId)),
    ).toHaveLength(0);
    expect(
      await db
        .select()
        .from(schema.orderEvents)
        .where(eq(schema.orderEvents.orderId, orderId)),
    ).toHaveLength(0);
    expect(await userExists(dueOwner)).toBe(false);
    expect(
      await db
        .select()
        .from(schema.session)
        .where(eq(schema.session.userId, dueOwner)),
    ).toHaveLength(0);
    expect(await userExists(recentOwner)).toBe(true);

    const archived = await db
      .select()
      .from(schema.archivedPayments)
      .where(eq(schema.archivedPayments.storeId, due.storeId));
    expect(archived).toHaveLength(1);
    expect(archived[0]).toMatchObject({
      id: paid?.id,
      ownerEmail: `${dueOwner}@example.com`,
      amountCents: 9900,
      providerPaymentId: `mp-${due.storeId}`,
      status: "approved",
    });

    // Arquivo fiscal com mais de 5 anos é apagado na varredura (o recente fica).
    await db
      .update(schema.archivedPayments)
      .set({ paymentCreatedAt: addDays(now, -5 * 366) })
      .where(eq(schema.archivedPayments.storeId, due.storeId));
    const later = await deleteClosedStores(now);
    expect(later.purgedPaymentRecords).toBeGreaterThanOrEqual(1);
    expect(
      await db
        .select()
        .from(schema.archivedPayments)
        .where(eq(schema.archivedPayments.storeId, due.storeId)),
    ).toHaveLength(0);
    await deletePrefix(storeFilesPrefix(recent.storeId));
    await deletePrefix(storeFilesPrefix(open.storeId));
  });

  it("não apaga a usuária admin da plataforma", async () => {
    const s = await f.createTestStore();
    const owner = await ownerOf(s, "admin");
    const res = await deleteStoreCompletely(s.storeId);
    expect(res?.userDeleted).toBe(false);
    expect(await storeExists(s.storeId)).toBe(false);
    expect(await userExists(owner)).toBe(true);
    await db.delete(schema.user).where(eq(schema.user.id, owner));
  });

  it("com corte: loja reaberta não é apagada", async () => {
    const s = await f.createTestStore();
    const res = await deleteStoreCompletely(s.storeId, {
      onlyIfClosedBefore: new Date(),
    });
    expect(res).toBeNull();
    expect(await storeExists(s.storeId)).toBe(true);
  });
});
