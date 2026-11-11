// Integração contra o Postgres do worktree (pnpm infra:up && pnpm db:migrate).
import { getSystemDb, schema, withStore } from "@capaki/db";
import { addDays, NO_OPTION } from "@capaki/domain";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TestStore } from "./test/fixtures";

vi.mock("@capaki/queue", () => ({ enqueue: vi.fn(async () => "job-id") }));
const { enqueue } = await import("@capaki/queue");
const {
  adjustCredits,
  applyPaymentUpdate,
  cancelOrderByToken,
  changeOrderStatus,
  consumeCredits,
  createPendingPayment,
  editOrderItem,
  expireDueOrders,
  getBalance,
  placeOrder,
  releaseCredits,
  reserveCredits,
  warnExpiringOrders,
} = await import("./index");
const f = await import("./test/fixtures");

const ctx = {
  ip: "203.0.113.9",
  appUrl: "https://capaki.test",
  ipHashSalt: "sal",
};
const db = getSystemDb();

afterAll(() => f.dropTestStores());
beforeEach(() => vi.mocked(enqueue).mockClear());

async function submit(
  s: TestStore,
  items = [f.cartItem(s)],
  extra: { ip?: string; phone?: string } = {},
) {
  return placeOrder(
    {
      storeSlug: s.slug,
      items,
      customerName: "Ana Clara",
      customerWhatsapp: extra.phone ?? f.nextPhone(),
    },
    { ...ctx, ip: extra.ip ?? `198.51.100.${Math.floor(Math.random() * 250)}` },
  );
}

async function okOrder(
  s: TestStore,
  items?: Parameters<typeof submit>[1],
  extra?: Parameters<typeof submit>[2],
) {
  const { result, jobs } = await submit(s, items, extra);
  if (!result.ok)
    throw new Error(`pedido recusado: ${result.error} ${result.message}`);
  return { ...result, jobs };
}

describe("extrato de créditos", () => {
  it("reserva, consome e libera mantendo saldo e extrato em sincronia", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const o1 = crypto.randomUUID();
    const o2 = crypto.randomUUID();
    await withStore(s.storeId, async (tx) => {
      await reserveCredits(tx, s.storeId, o1, 3);
      await consumeCredits(tx, s.storeId, o1, 3);
      await reserveCredits(tx, s.storeId, o2, 2);
      await releaseCredits(tx, s.storeId, o2, 2);
    });
    const ledger = await f.ledgerOf(s.storeId);
    expect(
      ledger.map((e) => [
        e.kind,
        e.balanceDelta,
        e.reservedDelta,
        e.balanceAfter,
        e.reservedAfter,
      ]),
    ).toEqual([
      ["reserve", 0, 3, 10, 3],
      ["consume", -3, -3, 7, 0],
      ["reserve", 0, 2, 7, 2],
      ["release", 0, -2, 7, 0],
    ]);
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 7,
      reserved: 0,
    });
  });

  it("uma transação que falha não deixa movimento pela metade", async () => {
    const s = await f.createTestStore({ credits: 2 });
    await expect(
      withStore(s.storeId, async (tx) => {
        await reserveCredits(tx, s.storeId, crypto.randomUUID(), 2);
        await consumeCredits(tx, s.storeId, crypto.randomUUID(), 3);
      }),
    ).rejects.toMatchObject({ code: "insufficient_credits" });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 2,
      reserved: 0,
    });
    expect(await f.ledgerOf(s.storeId)).toHaveLength(0);
  });

  it("nunca reserva além do disponível", async () => {
    const s = await f.createTestStore({ credits: 1 });
    await expect(
      withStore(s.storeId, (tx) =>
        reserveCredits(tx, s.storeId, crypto.randomUUID(), 2),
      ),
    ).rejects.toMatchObject({ code: "insufficient_credits" });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 1,
      reserved: 0,
    });
    expect(await f.ledgerOf(s.storeId)).toHaveLength(0);
  });

  it("cada pedido reserva no máximo uma vez (índice único)", async () => {
    const s = await f.createTestStore({ credits: 5 });
    const id = crypto.randomUUID();
    await withStore(s.storeId, (tx) => reserveCredits(tx, s.storeId, id, 1));
    await expect(
      withStore(s.storeId, (tx) => reserveCredits(tx, s.storeId, id, 1)),
    ).rejects.toThrow();
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 5,
      reserved: 1,
    });
  });

  it("avisa saldo baixo uma vez por dia", async () => {
    const s = await f.createTestStore({ credits: 7 });
    const a = await withStore(s.storeId, (tx) =>
      reserveCredits(tx, s.storeId, crypto.randomUUID(), 1),
    );
    expect(a.lowBalanceAlert).toBe(false); // 6 disponíveis
    const b = await withStore(s.storeId, (tx) =>
      reserveCredits(tx, s.storeId, crypto.randomUUID(), 1),
    );
    expect(b.lowBalanceAlert).toBe(true); // 5
    const c = await withStore(s.storeId, (tx) =>
      reserveCredits(tx, s.storeId, crypto.randomUUID(), 1),
    );
    expect(c.lowBalanceAlert).toBe(false); // já avisou hoje
  });

  it("ajuste manual exige motivo e não deixa o saldo abaixo do reservado", async () => {
    const s = await f.createTestStore({ credits: 3 });
    await okOrder(s);
    await expect(
      adjustCredits(s.storeId, 5, "  ", "admin"),
    ).rejects.toMatchObject({ code: "reason_required" });
    await expect(
      adjustCredits(s.storeId, -3, "estorno", "admin"),
    ).rejects.toMatchObject({ code: "insufficient_credits" });
    const moved = await adjustCredits(s.storeId, -2, "estorno", "admin");
    expect(moved).toMatchObject({ balance: 1, reserved: 1, available: 0 });
    // Busca pelo tipo, não pela posição: a ordem por horário não é garantida entre conexões
    // (relógio do Postgres no Docker pode ajustar), e só o ajuste aprovado deve virar linha.
    const adjustments = (await f.ledgerOf(s.storeId)).filter(
      (e) => e.kind === "manual_adjustment",
    );
    expect(adjustments).toHaveLength(1);
    expect(adjustments[0]).toMatchObject({
      kind: "manual_adjustment",
      reason: "estorno",
      actor: "admin",
      balanceDelta: -2,
    });
    expect(await getBalance(s.storeId)).toEqual({
      balance: 1,
      reserved: 1,
      available: 0,
    });
  });
});

describe("envio do pedido", () => {
  it("com saldo: reserva 1 crédito por item e fica aguardando aprovação", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const items = [
      f.cartItem(s, { quantity: 30 }),
      f.cartItem(s, { quantity: 2 }),
    ];
    const r = await okOrder(s, items);
    expect(r.status).toBe("awaiting_approval");
    expect(r.orderNumber).toBe(1);
    expect(r.totalCents).toBe(6000 * 32);
    expect(r.trackingToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(r.sellerWhatsappLink).toContain("https://wa.me/5511988887777?text=");
    expect(decodeURIComponent(r.sellerWhatsappLink)).toContain(
      `Fiz o pedido #1 na sua loja: 30× Agenda 2027 A5, 2× Agenda 2027 A5. Total R$ 1.920,00. Acompanhar: https://capaki.test/pedido/${r.trackingToken}`,
    );
    const order = await f.orderStatus(r.orderId);
    expect(order).toMatchObject({
      creditsRequired: 2,
      status: "awaiting_approval",
    });
    expect(order.customerWhatsapp).toMatch(/^5511/);
    expect(order.customerIpHash).toHaveLength(64);
    expect(order.expiresAt?.getTime()).toBeGreaterThan(
      Date.now() + 6.9 * 86400000,
    );
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 10,
      reserved: 2,
    });
    expect(r.jobs.map((j) => j.name).sort()).toEqual([
      "notify.seller",
      "order-item.thumbnail",
      "order-item.thumbnail",
    ]);
    expect(r.jobs.find((j) => j.name === "notify.seller")?.data).toMatchObject({
      kind: "order_new",
    });
  });

  it("guarda o degradê do texto no pedido; degradê com cor inválida é recusado", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const design = f.artDesign(s.artId);
    const gradient = { toHex: "#8e44ad", direction: "diagonal" } as const;
    const withGradient = {
      ...design,
      textBoxes: design.textBoxes.map((t) => ({ ...t, gradient })),
    };
    const r = await okOrder(s, [
      f.cartItem(s, { mode: "diy", designId: undefined, design: withGradient }),
    ]);
    const [item] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, r.orderId));
    expect(item?.design.textBoxes[0]?.gradient).toEqual(gradient);

    const bad = {
      ...design,
      textBoxes: design.textBoxes.map((t) => ({
        ...t,
        gradient: { toHex: "roxo", direction: "diagonal" as const },
      })),
    };
    const { result } = await submit(s, [
      f.cartItem(s, { mode: "diy", designId: undefined, design: bad }),
    ]);
    expect(result.ok).toBe(false);
  });

  it("grava o retrato do catálogo do banco (preço, gabarito, opções, DPI)", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const r = await okOrder(s, [
      f.cartItem(s, {
        mode: "diy",
        designId: undefined,
        design: {
          ...f.artDesign(s.lowResArtId),
          backCover: { kind: "solid", colorHex: "#000000" },
        },
        optionIds: { [s.backGroupId]: s.backSolidOptionId },
      }),
    ]);
    const [item] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, r.orderId));
    expect(item).toBeDefined();
    if (!item) return;
    expect(item.unitPriceCents).toBe(6000);
    expect(item.printSpec.trimWidth).toBe(155);
    expect(item.design.background).toMatchObject({
      kind: "art",
      pixelSize: { width: 800, height: 1000 },
    });
    // a contracapa vem da opção escolhida, não do navegador
    expect(item.design.backCover).toEqual({
      kind: "solid",
      colorHex: "#f6dfe4",
    });
    expect(item.options.map((o) => o.optionName)).toEqual(["Dourado", "Rosa"]);
    expect(item.lowRes).toBe(true);
    expect(item.effectiveDpi).toBeLessThan(200);
    expect((await f.orderStatus(r.orderId)).hasLowResWarning).toBe(true);
  });

  it("acessório opcional: 'sem elástico' fica gravado; 'sem' em grupo obrigatório é recusado", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const [elastic] = await db
      .insert(schema.optionGroups)
      .values({
        storeId: s.storeId,
        productId: s.productId,
        name: "Elástico",
        kind: "elastic",
        position: 2,
      })
      .returning();
    if (!elastic) throw new Error("grupo");
    const [black] = await db
      .insert(schema.options)
      .values({
        storeId: s.storeId,
        groupId: elastic.id,
        name: "Preto",
        colorHex: "#111111",
      })
      .returning();
    if (!black) throw new Error("opção");
    await db
      .update(schema.optionGroups)
      .set({ defaultOptionId: black.id })
      .where(eq(schema.optionGroups.id, elastic.id));

    const r = await okOrder(s, [
      f.cartItem(s, { optionIds: { [elastic.id]: NO_OPTION } }),
    ]);
    const [item] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, r.orderId));
    expect(item?.options.find((o) => o.groupId === elastic.id)).toEqual({
      groupId: elastic.id,
      groupName: "Elástico",
      groupKind: "elastic",
      optionId: NO_OPTION,
      optionName: "Sem elástico",
      colorHex: null,
    });

    // Sem escolha: vem o padrão da vendedora.
    const d = await okOrder(s, [f.cartItem(s)]);
    const [def] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, d.orderId));
    expect(def?.options.find((o) => o.groupId === elastic.id)?.optionName).toBe(
      "Preto",
    );

    // Arame é obrigatório.
    expect(
      (
        await submit(s, [
          f.cartItem(s, { optionIds: { [s.wireGroupId]: NO_OPTION } }),
        ])
      ).result,
    ).toMatchObject({ ok: false, error: "invalid_input" });
  });

  it("sem saldo: fica em espera sem reservar; acima de 10 itens a loja recusa", async () => {
    const s = await f.createTestStore({ credits: 0 });
    const many = (n: number) => Array.from({ length: n }, () => f.cartItem(s));
    const held = await okOrder(s, many(6));
    expect(held.status).toBe("awaiting_credits");
    expect(
      held.jobs.find((j) => j.name === "notify.seller")?.data,
    ).toMatchObject({ kind: "order_held" });
    expect((await okOrder(s, many(4))).status).toBe("awaiting_credits");
    const { result } = await submit(s, many(1));
    expect(result).toMatchObject({ ok: false, error: "store_not_accepting" });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 0,
      reserved: 0,
    });
  });

  it("limita 3 pendentes por WhatsApp ou por IP", async () => {
    const s = await f.createTestStore({ credits: 20 });
    const phone = f.nextPhone();
    for (let i = 0; i < 3; i++) await okOrder(s, undefined, { phone });
    expect((await submit(s, undefined, { phone })).result).toMatchObject({
      ok: false,
      error: "too_many_pending",
    });
    for (let i = 0; i < 3; i++)
      await okOrder(s, undefined, { ip: "192.0.2.1" });
    expect(
      (await submit(s, undefined, { ip: "192.0.2.1" })).result,
    ).toMatchObject({ ok: false, error: "too_many_pending" });
  });

  it("recusa loja suspensa, WhatsApp inválido e itens indisponíveis", async () => {
    const suspended = await f.createTestStore({
      credits: 5,
      status: "suspended",
    });
    expect((await submit(suspended)).result).toMatchObject({
      ok: false,
      error: "store_unavailable",
    });
    const s = await f.createTestStore({ credits: 5 });
    expect((await submit(s, undefined, { phone: "123" })).result).toMatchObject(
      { ok: false, error: "invalid_input" },
    );
    expect(
      (await submit(s, [f.cartItem(s, { productSizeId: s.inactiveSizeId })]))
        .result,
    ).toMatchObject({
      ok: false,
      error: "item_unavailable",
    });
    expect(
      (
        await submit(s, [
          f.cartItem(s, {
            optionIds: { [s.wireGroupId]: crypto.randomUUID() },
          }),
        ])
      ).result,
    ).toMatchObject({
      ok: false,
      error: "item_unavailable",
    });
    const other = await f.createTestStore();
    // capa de outra loja
    expect(
      (
        await submit(s, [
          f.cartItem(s, {
            mode: "diy",
            designId: undefined,
            design: f.artDesign(other.artId),
          }),
        ])
      ).result,
    ).toMatchObject({
      ok: false,
      error: "item_unavailable",
    });
    // fonte inexistente (faça você mesmo: a cliente escolhe a fonte)
    const bad = f.artDesign(s.artId);
    const box = bad.textBoxes[0];
    if (box) box.fontId = "platform:nao-existe";
    bad.background = { kind: "solid", colorHex: "#ffffff" };
    expect(
      (
        await submit(s, [
          f.cartItem(s, { mode: "diy", designId: undefined, design: bad }),
        ])
      ).result,
    ).toMatchObject({ ok: false, error: "invalid_input" });
    // mais de 5 caixas
    const six = f.artDesign(s.artId);
    six.textBoxes = Array.from({ length: 6 }, (_, i) => ({
      ...(six.textBoxes[0] as (typeof six.textBoxes)[number]),
      id: `t${i}`,
    }));
    expect(
      (await submit(s, [f.cartItem(s, { design: six })])).result,
    ).toMatchObject({ ok: false, error: "invalid_input" });
    // modelo pronto com outra capa
    expect(
      (await submit(s, [f.cartItem(s, { design: f.artDesign(s.lowResArtId) })]))
        .result,
    ).toMatchObject({
      ok: false,
      error: "invalid_input",
    });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 5,
      reserved: 0,
    });
  });

  it("modelo pronto: a cliente personaliza tudo (estilo, caixas a mais ou a menos)", async () => {
    const s = await f.createTestStore({ credits: 5 });
    const design = f.artDesign(s.artId, "Maria Luiza");
    const box = design.textBoxes[0];
    if (!box) throw new Error("caixa");
    box.colorHex = "#ff0000";
    box.align = "left";
    design.textBoxes.push({ ...box, id: "frase", text: "Meu ano" });
    const order = await okOrder(s, [f.cartItem(s, { design })]);
    const [item] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, order.orderId));
    expect(item?.design.textBoxes).toHaveLength(2);
    expect(item?.design.textBoxes[0]).toMatchObject({
      text: "Maria Luiza",
      colorHex: "#ff0000",
      align: "left",
    });
    // sem nenhum texto também vale
    const none = f.artDesign(s.artId);
    none.textBoxes = [];
    await okOrder(s, [f.cartItem(s, { design: none })]);
  });

  it("liga a imagem da cliente ao pedido e não deixa reusar em outro", async () => {
    const s = await f.createTestStore({ credits: 5 });
    const diy = f.cartItem(s, {
      mode: "diy",
      designId: undefined,
      design: {
        ...f.artDesign(s.artId),
        background: {
          kind: "upload",
          uploadId: s.uploadId,
          pixelSize: { width: 1, height: 1 },
        },
      },
    });
    const r = await okOrder(s, [diy]);
    const [up] = await db
      .select()
      .from(schema.customerUploads)
      .where(eq(schema.customerUploads.id, s.uploadId));
    expect(up?.orderId).toBe(r.orderId);
    expect((await submit(s, [diy])).result).toMatchObject({
      ok: false,
      error: "item_unavailable",
    });
  });

  it("concorrência: dois envios simultâneos nunca reservam além do saldo", async () => {
    const s = await f.createTestStore({ credits: 1 });
    const results = await Promise.all([okOrder(s), okOrder(s)]);
    expect(results.map((r) => r.status).sort()).toEqual([
      "awaiting_approval",
      "awaiting_credits",
    ]);
    expect(results.map((r) => r.orderNumber).sort()).toEqual([1, 2]);
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 1,
      reserved: 1,
    });
  });

  it("concorrência: rajada de envios reserva exatamente o disponível e numera sem buracos", async () => {
    const s = await f.createTestStore({ credits: 3 });
    const results = await Promise.all(
      Array.from({ length: 8 }, () => okOrder(s)),
    );
    expect(
      results.filter((r) => r.status === "awaiting_approval"),
    ).toHaveLength(3);
    expect(results.filter((r) => r.status === "awaiting_credits")).toHaveLength(
      5,
    );
    expect(results.map((r) => r.orderNumber).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 3,
      reserved: 3,
    });
    expect(
      (await f.ledgerOf(s.storeId)).filter((e) => e.kind === "reserve"),
    ).toHaveLength(3);
  });
});

describe("mudanças de status", () => {
  it("aprovar consome a reserva e pede o PDF", async () => {
    const s = await f.createTestStore({ credits: 4 });
    const r = await okOrder(s, [f.cartItem(s), f.cartItem(s)]);
    const res = await changeOrderStatus({
      storeId: s.storeId,
      orderId: r.orderId,
      to: "approved",
      actorUserId: "u1",
    });
    expect(res.order.status).toBe("approved");
    expect(res.order.approvedAt).not.toBeNull();
    expect(res.order.expiresAt).toBeNull();
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 2,
      reserved: 0,
    });
    expect(enqueue).toHaveBeenCalledWith("order.render-pdf", {
      storeId: s.storeId,
      orderId: r.orderId,
    });
    await expect(
      changeOrderStatus({
        storeId: s.storeId,
        orderId: r.orderId,
        to: "approved",
        actorUserId: "u1",
      }),
    ).rejects.toMatchObject({ code: "invalid_transition" });
    await changeOrderStatus({
      storeId: s.storeId,
      orderId: r.orderId,
      to: "in_production",
      actorUserId: "u1",
    });
    const delivered = await changeOrderStatus({
      storeId: s.storeId,
      orderId: r.orderId,
      to: "delivered",
      actorUserId: "u1",
    });
    expect(delivered.order.deliveredAt).not.toBeNull();
    expect(enqueue).toHaveBeenCalledWith("order.purge-files", {
      storeId: s.storeId,
      orderId: r.orderId,
    });
    const events = await db
      .select()
      .from(schema.orderEvents)
      .where(eq(schema.orderEvents.orderId, r.orderId))
      .orderBy(schema.orderEvents.createdAt);
    expect(events.map((e) => e.toStatus)).toEqual([
      "awaiting_approval",
      "approved",
      "in_production",
      "delivered",
    ]);
  });

  it("pedido em espera não é aprovado: pede créditos", async () => {
    const s = await f.createTestStore({ credits: 0 });
    const r = await okOrder(s);
    await expect(
      changeOrderStatus({
        storeId: s.storeId,
        orderId: r.orderId,
        to: "approved",
        actorUserId: "u1",
      }),
    ).rejects.toMatchObject({ code: "awaiting_credits" });
  });

  it("recusar libera a reserva e passa para a fila de espera", async () => {
    const s = await f.createTestStore({ credits: 1 });
    const first = await okOrder(s);
    const held = await okOrder(s);
    expect(held.status).toBe("awaiting_credits");
    await changeOrderStatus({
      storeId: s.storeId,
      orderId: first.orderId,
      to: "rejected",
      actorUserId: "u1",
      note: "sem estoque",
    });
    expect((await f.orderStatus(first.orderId)).status).toBe("rejected");
    expect((await f.orderStatus(held.orderId)).status).toBe(
      "awaiting_approval",
    );
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 1,
      reserved: 1,
    });
    const kinds = (await f.ledgerOf(s.storeId)).map((e) => e.kind);
    expect(kinds).toEqual(["reserve", "release", "reserve"]);
  });

  it("a cliente cancela pelo token só enquanto pendente; a imagem volta a ser rascunho", async () => {
    const s = await f.createTestStore({ credits: 2 });
    const diy = f.cartItem(s, {
      mode: "diy",
      designId: undefined,
      design: {
        ...f.artDesign(s.artId),
        background: {
          kind: "upload",
          uploadId: s.uploadId,
          pixelSize: { width: 1, height: 1 },
        },
      },
    });
    const r = await okOrder(s, [diy]);
    const res = await cancelOrderByToken(r.trackingToken);
    expect(res.order.status).toBe("cancelled");
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 2,
      reserved: 0,
    });
    const [up] = await db
      .select()
      .from(schema.customerUploads)
      .where(eq(schema.customerUploads.id, s.uploadId));
    expect(up?.orderId).toBeNull();

    const approved = await okOrder(s);
    await changeOrderStatus({
      storeId: s.storeId,
      orderId: approved.orderId,
      to: "approved",
      actorUserId: "u1",
    });
    await expect(
      cancelOrderByToken(approved.trackingToken),
    ).rejects.toMatchObject({ code: "invalid_transition" });
    await expect(
      cancelOrderByToken("token-que-nao-existe-123"),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("vendedora edita item: nova versão no histórico, sem custo de crédito", async () => {
    const s = await f.createTestStore({ credits: 2 });
    const r = await okOrder(s);
    await changeOrderStatus({
      storeId: s.storeId,
      orderId: r.orderId,
      to: "approved",
      actorUserId: "u1",
    });
    const [item] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, r.orderId));
    if (!item) throw new Error("item");
    vi.mocked(enqueue).mockClear();
    const edited = await editOrderItem({
      storeId: s.storeId,
      orderId: r.orderId,
      itemId: item.id,
      design: f.artDesign(s.artId, "Ana Clara Souza"),
      actorUserId: "u1",
    });
    expect(edited.version).toBe(2);
    const versions = await db
      .select()
      .from(schema.orderItemVersions)
      .where(eq(schema.orderItemVersions.orderItemId, item.id));
    expect(versions.map((v) => [v.version, v.editedBy]).sort()).toEqual([
      [1, "customer"],
      [2, "u1"],
    ]);
    const [after] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.id, item.id));
    expect(after?.design.textBoxes[0]?.text).toBe("Ana Clara Souza");
    expect(enqueue).toHaveBeenCalledWith("order.render-pdf", {
      storeId: s.storeId,
      orderId: r.orderId,
    });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 1,
      reserved: 0,
    });
  });
});

describe("compra de créditos", () => {
  it("credita uma única vez e libera a fila de espera por ordem de chegada", async () => {
    const s = await f.createTestStore({ credits: 0 });
    const a = await okOrder(s, [f.cartItem(s), f.cartItem(s)]);
    const b = await okOrder(s);
    const payment = await createPendingPayment(s.storeId, "p30");
    expect(payment).toMatchObject({
      status: "pending",
      credits: 30,
      amountCents: 8990,
    });
    const update = {
      paymentId: payment.id,
      status: "approved" as const,
      providerPaymentId: `mp-${payment.id}`,
      paidAmountCents: 8990,
    };
    const [first, second] = await Promise.all([
      applyPaymentUpdate(update),
      applyPaymentUpdate(update),
    ]);
    expect([first.credited, second.credited].sort()).toEqual([false, true]);
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 30,
      reserved: 3,
    });
    expect((await f.orderStatus(a.orderId)).status).toBe("awaiting_approval");
    expect((await f.orderStatus(b.orderId)).status).toBe("awaiting_approval");
    expect(
      (await f.ledgerOf(s.storeId)).filter((e) => e.kind === "purchase"),
    ).toHaveLength(1);
  });

  it("extrato em ordem: a compra vem antes das reservas que ela libera (mesma transação)", async () => {
    const s = await f.createTestStore({ credits: 0 });
    const held = await okOrder(s, [f.cartItem(s), f.cartItem(s)]);
    const payment = await createPendingPayment(s.storeId, "p30");
    await applyPaymentUpdate({
      paymentId: payment.id,
      status: "approved",
      providerPaymentId: `mp-${payment.id}`,
      paidAmountCents: 8990,
    });
    const ledger = await f.ledgerOf(s.storeId);
    const purchase = ledger.find((e) => e.kind === "purchase");
    const reserve = ledger.find(
      (e) => e.kind === "reserve" && e.orderId === held.orderId,
    );
    // now() é o início da transação: sem clock_timestamp() as duas linhas teriam a mesma hora e
    // o extrato (ordenado por created_at) mostraria a ordem que o banco quisesse.
    // Compara no banco (microssegundos; o Date do JS só tem milissegundos).
    const [cmp] = await db.execute<{ after: boolean }>(sql`
      select r.created_at > p.created_at as after
      from credit_ledger r, credit_ledger p
      where r.id = ${reserve?.id ?? null}::uuid and p.id = ${purchase?.id ?? null}::uuid`);
    expect(cmp?.after).toBe(true);
  });

  it("recusa valor menor que o pacote", async () => {
    const s = await f.createTestStore();
    const p = await createPendingPayment(s.storeId, "p80");
    await expect(
      applyPaymentUpdate({
        paymentId: p.id,
        status: "approved",
        providerPaymentId: "x",
        paidAmountCents: 100,
      }),
    ).rejects.toMatchObject({ code: "invalid_amount" });
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 0,
      reserved: 0,
    });
  });

  it("pagamento recusado não credita", async () => {
    const s = await f.createTestStore();
    const p = await createPendingPayment(s.storeId, "p400");
    const res = await applyPaymentUpdate({
      paymentId: p.id,
      status: "rejected",
      providerPaymentId: "y",
      paidAmountCents: null,
    });
    expect(res).toMatchObject({
      credited: false,
      payment: { status: "rejected" },
    });
    await expect(
      createPendingPayment(s.storeId, "nao-existe"),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("prazos", () => {
  it("expira pendentes com 7 dias, devolve a reserva e avisa 1 dia antes", async () => {
    const s = await f.createTestStore({ credits: 1 });
    const r = await okOrder(s);
    const held = await okOrder(s);
    const sixDaysLater = addDays(new Date(), 6.5);
    expect(await warnExpiringOrders(sixDaysLater)).toBeGreaterThanOrEqual(2);
    expect(enqueue).toHaveBeenCalledWith("notify.seller", {
      storeId: s.storeId,
      kind: "order_expiring",
      orderId: r.orderId,
    });
    vi.mocked(enqueue).mockClear();
    await warnExpiringOrders(sixDaysLater);
    expect(
      vi
        .mocked(enqueue)
        .mock.calls.filter(
          (c) => (c[1] as { storeId?: string }).storeId === s.storeId,
        ),
    ).toHaveLength(0);

    await expireDueOrders(addDays(new Date(), 8));
    expect((await f.orderStatus(r.orderId)).status).toBe("expired");
    expect((await f.orderStatus(held.orderId)).status).toBe("expired");
    expect(await f.storeCredits(s.storeId)).toEqual({
      balance: 1,
      reserved: 0,
    });
  });
});

describe("modelo pronto segue as regras do produto (§6.6)", () => {
  async function setRules(s: TestStore, rules: object, layoutLocked = false) {
    await db
      .update(schema.products)
      .set({
        designRules: rules,
        ...(layoutLocked
          ? {
              defaultTextLayout: f
                .artDesign("layout")
                .textBoxes.map((b) => ({ ...b, locked: true })),
            }
          : {}),
      })
      .where(eq(schema.products.id, s.productId));
  }

  it("padrão: a cliente muda tudo (cor, posição, caixa nova)", async () => {
    const s = await f.createTestStore({ credits: 10 });
    const base = f.artDesign(s.artId);
    const [nome] = base.textBoxes;
    if (!nome) throw new Error("caixa");
    const design = {
      ...base,
      textBoxes: [
        { ...nome, colorHex: "#ff0000", x: 10, fontSize: 20 },
        { ...nome, id: "nova", text: "2027", y: 40 },
      ],
    };
    await okOrder(s, [f.cartItem(s, { design })]);
  });

  it("só as palavras: troca o texto; caixa nova ou outra cor é recusada", async () => {
    const s = await f.createTestStore({ credits: 10 });
    await setRules(s, { texts: "words" });
    await okOrder(s, [
      f.cartItem(s, { design: f.artDesign(s.artId, "Maria") }),
    ]);
    const base = f.artDesign(s.artId);
    const [nome] = base.textBoxes;
    if (!nome) throw new Error("caixa");
    const recolored = {
      ...base,
      textBoxes: [{ ...nome, colorHex: "#ff0000" }],
    };
    const r1 = await submit(s, [f.cartItem(s, { design: recolored })]);
    expect(r1.result).toMatchObject({ ok: false, error: "invalid_input" });
    const extra = {
      ...base,
      textBoxes: [nome, { ...nome, id: "nova", text: "oi" }],
    };
    const r2 = await submit(s, [f.cartItem(s, { design: extra })]);
    expect(r2.result).toMatchObject({ ok: false, error: "invalid_input" });
  });

  it("texto fixo do produto não muda; o faça você mesmo continua livre", async () => {
    const s = await f.createTestStore({ credits: 10 });
    await setRules(s, {}, true);
    const changed = await submit(s, [
      f.cartItem(s, { design: f.artDesign(s.artId, "Outro nome") }),
    ]);
    expect(changed.result).toMatchObject({ ok: false, error: "invalid_input" });
    await okOrder(s, [
      f.cartItem(s, { design: f.artDesign(s.artId, "Ana Clara") }),
    ]);
    await okOrder(s, [
      f.cartItem(s, {
        mode: "diy",
        designId: undefined,
        design: f.artDesign(s.artId, "Outro nome"),
      }),
    ]);
  });

  it("opção que a vendedora tirou do modelo é recusada; no faça você mesmo continua valendo", async () => {
    const s = await f.createTestStore({ credits: 10 });
    // O modelo não oferece o prata (cartItem pede prata).
    await db
      .update(schema.designs)
      .set({ hiddenOptionIds: [s.wireOptionIds[1]] })
      .where(eq(schema.designs.id, s.designId));
    const r = await submit(s, [f.cartItem(s)]);
    expect(r.result).toMatchObject({ ok: false });
    await okOrder(s, [
      f.cartItem(s, {
        optionIds: { [s.wireGroupId]: s.wireOptionIds[0] },
      }),
    ]);
    await okOrder(s, [f.cartItem(s, { mode: "diy", designId: undefined })]);
  });

  it("opção fixa vai no padrão da vendedora e o enquadramento travado é o do modelo", async () => {
    const s = await f.createTestStore({ credits: 10 });
    await setRules(s, { coverAdjust: false, fixedGroupIds: [s.wireGroupId] });
    const design = {
      ...f.artDesign(s.artId),
      background: {
        kind: "art" as const,
        artId: s.artId,
        adjust: { zoom: 2, offsetX: 5, offsetY: 5 },
      },
    };
    // A cliente pediu prata (cartItem) e zoom 2: vale o dourado (padrão) e o enquadramento automático.
    const r = await okOrder(s, [f.cartItem(s, { design })]);
    const [item] = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, r.orderId));
    expect(
      item?.options.find((o) => o.groupId === s.wireGroupId)?.optionId,
    ).toBe(s.wireOptionIds[0]);
    const bg = item?.design.background;
    expect(bg?.kind === "art" ? bg.adjust : undefined).toBeUndefined();
  });
});
