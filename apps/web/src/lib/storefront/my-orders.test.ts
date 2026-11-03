import { describe, expect, it } from "vitest";
import {
  emptySavedOrders,
  isTrackingToken,
  MAX_SAVED_ORDERS,
  parseSavedOrders,
  removeSavedOrder,
  type SavedOrder,
  sanitizeTokens,
  saveLinkMessage,
  toneForStatus,
  upsertSavedOrder,
  whatsappToSelfLink,
} from "./my-orders";

const tok = (n: number) => `tok_${String(n).padStart(28, "0")}`; // 32 caracteres, como o real

const order = (n: number, day = n): Omit<SavedOrder, "savedAt"> => ({
  token: tok(n),
  number: n,
  submittedAt: new Date(Date.UTC(2026, 9, 1 + (day % 28), 12)).toISOString(),
  totalCents: 1000 * n,
});

describe("isTrackingToken", () => {
  it("aceita base64url de 16 a 64 caracteres", () => {
    expect(isTrackingToken("A".repeat(16))).toBe(true);
    expect(isTrackingToken("aZ09_-".repeat(5))).toBe(true);
    expect(isTrackingToken("x".repeat(64))).toBe(true);
  });
  it("recusa curto, longo, caracteres estranhos e não-strings", () => {
    expect(isTrackingToken("A".repeat(15))).toBe(false);
    expect(isTrackingToken("x".repeat(65))).toBe(false);
    expect(isTrackingToken(`${"a".repeat(20)}/../`)).toBe(false);
    expect(isTrackingToken(`${"a".repeat(20)} or 1=1`)).toBe(false);
    expect(isTrackingToken(123)).toBe(false);
    expect(isTrackingToken(null)).toBe(false);
  });
});

describe("parseSavedOrders", () => {
  it("devolve lista vazia para nada, JSON quebrado ou versão errada", () => {
    expect(parseSavedOrders(null)).toEqual(emptySavedOrders());
    expect(parseSavedOrders("{")).toEqual(emptySavedOrders());
    expect(parseSavedOrders('{"v":2,"orders":[]}')).toEqual(emptySavedOrders());
    expect(parseSavedOrders('{"v":1,"orders":{}}')).toEqual(emptySavedOrders());
    expect(parseSavedOrders("null")).toEqual(emptySavedOrders());
  });

  it("descarta registros inválidos e repetidos, mantendo os bons", () => {
    const good = { ...order(1), savedAt: 5 };
    const raw = JSON.stringify({
      v: 1,
      orders: [
        good,
        { ...good }, // repetido
        { ...order(2), token: "curto", savedAt: 1 },
        { ...order(3), number: 0, savedAt: 1 },
        { ...order(4), totalCents: -1, savedAt: 1 },
        { ...order(5), submittedAt: "ontem", savedAt: 1 },
        { ...order(6), savedAt: "x" },
        "lixo",
        null,
      ],
    });
    expect(parseSavedOrders(raw).orders).toEqual([good]);
  });

  it("remove campos extras e ordena do mais novo para o mais antigo", () => {
    const raw = JSON.stringify({
      v: 1,
      orders: [
        { ...order(1), savedAt: 1, customerName: "não guardar" },
        { ...order(3), savedAt: 1 },
        { ...order(2), savedAt: 1 },
      ],
    });
    const out = parseSavedOrders(raw).orders;
    expect(out.map((o) => o.number)).toEqual([3, 2, 1]);
    expect(Object.keys(out[2] ?? {}).sort()).toEqual([
      "number",
      "savedAt",
      "submittedAt",
      "token",
      "totalCents",
    ]);
  });

  it("limita a MAX_SAVED_ORDERS", () => {
    const orders = Array.from({ length: MAX_SAVED_ORDERS + 5 }, (_, i) => ({
      ...order(i + 1, 0),
      submittedAt: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
      savedAt: 1,
    }));
    const out = parseSavedOrders(JSON.stringify({ v: 1, orders })).orders;
    expect(out).toHaveLength(MAX_SAVED_ORDERS);
    expect(out[0]?.number).toBe(MAX_SAVED_ORDERS + 5);
  });
});

describe("upsertSavedOrder / removeSavedOrder", () => {
  it("acrescenta, atualiza pelo token e não duplica", () => {
    let s = upsertSavedOrder(emptySavedOrders(), order(1), 100);
    s = upsertSavedOrder(s, order(2), 200);
    s = upsertSavedOrder(s, { ...order(1), totalCents: 999 }, 300);
    expect(s.orders.map((o) => o.number)).toEqual([2, 1]);
    expect(s.orders[1]).toMatchObject({ totalCents: 999, savedAt: 300 });
  });

  it("ignora pedido inválido (ex.: token fora do formato)", () => {
    const s = upsertSavedOrder(emptySavedOrders(), order(1), 1);
    expect(upsertSavedOrder(s, { ...order(2), token: "x" }, 2)).toBe(s);
  });

  it("descarta o mais antigo ao passar do teto", () => {
    let s = emptySavedOrders();
    for (let i = 1; i <= MAX_SAVED_ORDERS + 1; i++)
      s = upsertSavedOrder(
        s,
        {
          ...order(i),
          submittedAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
        },
        i,
      );
    expect(s.orders).toHaveLength(MAX_SAVED_ORDERS);
    expect(s.orders.some((o) => o.number === 1)).toBe(false);
  });

  it("remove pelo token", () => {
    let s = upsertSavedOrder(emptySavedOrders(), order(1), 1);
    s = upsertSavedOrder(s, order(2), 2);
    expect(removeSavedOrder(s, tok(1)).orders.map((o) => o.number)).toEqual([
      2,
    ]);
    expect(removeSavedOrder(s, tok(9)).orders).toHaveLength(2);
  });

  it("ida e volta pelo JSON preserva a lista", () => {
    let s = upsertSavedOrder(emptySavedOrders(), order(1), 1);
    s = upsertSavedOrder(s, order(2), 2);
    expect(parseSavedOrders(JSON.stringify(s))).toEqual(s);
  });
});

describe("sanitizeTokens (entrada do servidor)", () => {
  it("só aceita array de tokens válidos, sem repetição", () => {
    expect(sanitizeTokens("abc")).toEqual([]);
    expect(sanitizeTokens(null)).toEqual([]);
    expect(sanitizeTokens({ 0: tok(1) })).toEqual([]);
    expect(sanitizeTokens([tok(1), tok(1), "x", 5, null, tok(2)])).toEqual([
      tok(1),
      tok(2),
    ]);
  });
  it("limita a quantidade por consulta", () => {
    const many = Array.from({ length: 500 }, (_, i) => tok(i));
    expect(sanitizeTokens(many)).toHaveLength(MAX_SAVED_ORDERS);
  });
});

describe("toneForStatus", () => {
  it("classifica cada status", () => {
    expect(toneForStatus(null)).toBe("missing");
    expect(toneForStatus("awaiting_approval")).toBe("active");
    expect(toneForStatus("awaiting_credits")).toBe("active");
    expect(toneForStatus("approved")).toBe("active");
    expect(toneForStatus("in_production")).toBe("active");
    expect(toneForStatus("delivered")).toBe("done");
    expect(toneForStatus("rejected")).toBe("ended");
    expect(toneForStatus("cancelled")).toBe("ended");
    expect(toneForStatus("expired")).toBe("ended");
  });
});

describe("salvar link", () => {
  it("monta a mensagem e o wa.me sem número", () => {
    const msg = saveLinkMessage({
      storeName: "Ana Papelaria",
      orderNumber: 12,
      trackingUrl: "https://x.com/pedido/abc",
    });
    expect(msg).toContain("#12");
    expect(msg).toContain("Ana Papelaria");
    expect(msg).toContain("https://x.com/pedido/abc");
    const link = whatsappToSelfLink(msg);
    expect(link.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(link.split("text=")[1] ?? "")).toBe(msg);
  });
});
