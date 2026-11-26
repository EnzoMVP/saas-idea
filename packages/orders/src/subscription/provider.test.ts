import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isProviderAuthError,
  isProviderRefusal,
  ProviderError,
  searchInvoices,
} from "./provider";

describe("isProviderAuthError", () => {
  const err = (status: number) => new ProviderError("x", status, null);
  it("401/403 é erro de credencial (não é o cartão)", () => {
    expect(isProviderAuthError(err(401))).toBe(true);
    expect(isProviderAuthError(err(403))).toBe(true);
  });
  it("400/422 é recusa comum; 5xx e erros genéricos não são de credencial", () => {
    expect(isProviderAuthError(err(400))).toBe(false);
    expect(isProviderRefusal(err(400))).toBe(true);
    expect(isProviderAuthError(err(500))).toBe(false);
    expect(isProviderAuthError(new Error("rede"))).toBe(false);
  });
});

// Imita o /authorized_payments/search do Mercado Pago: recusa limit > 15 (HTTP 400, como a API real).
function fakeSearch(total: number) {
  const calls: { limit: number; offset: number }[] = [];
  const fetchMock = vi.fn(async (input: string | URL) => {
    const url = new URL(String(input));
    const limit = Number(url.searchParams.get("limit"));
    const offset = Number(url.searchParams.get("offset") ?? 0);
    calls.push({ limit, offset });
    if (limit > 15)
      return new Response(
        JSON.stringify({ message: "Invalid value for limit", status: 400 }),
        { status: 400 },
      );
    const results = Array.from(
      { length: Math.max(0, Math.min(limit, total - offset)) },
      (_, i) => ({
        id: offset + i + 1,
        preapproval_id: "pre-1",
        status: "processed",
        transaction_amount: 89.9,
        payment: { id: 1000 + offset + i, status: "approved" },
      }),
    );
    return new Response(
      JSON.stringify({ results, paging: { offset, limit, total } }),
      { status: 200 },
    );
  });
  return { calls, fetchMock };
}

describe("searchInvoices", () => {
  beforeEach(() => {
    process.env.MERCADOPAGO_ACCESS_TOKEN = "TEST-token";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.MERCADOPAGO_ACCESS_TOKEN;
  });

  it("nunca pede mais de 15 por página (o Mercado Pago recusa acima disso)", async () => {
    const { calls, fetchMock } = fakeSearch(3);
    vi.stubGlobal("fetch", fetchMock);
    const invoices = await searchInvoices("pre-1");
    expect(invoices).toHaveLength(3);
    expect(calls).toEqual([{ limit: 15, offset: 0 }]);
  });

  it("percorre todas as páginas quando há mais de 15 faturas", async () => {
    const { calls, fetchMock } = fakeSearch(32);
    vi.stubGlobal("fetch", fetchMock);
    const invoices = await searchInvoices("pre-1");
    expect(invoices.map((i) => i.id)).toEqual(
      Array.from({ length: 32 }, (_, i) => String(i + 1)),
    );
    expect(calls.map((c) => c.offset)).toEqual([0, 15, 30]);
  });

  it("para na página exata quando o total é múltiplo de 15", async () => {
    const { calls, fetchMock } = fakeSearch(30);
    vi.stubGlobal("fetch", fetchMock);
    expect(await searchInvoices("pre-1")).toHaveLength(30);
    expect(calls.map((c) => c.offset)).toEqual([0, 15]);
  });

  it("sem faturas: uma chamada e lista vazia", async () => {
    const { calls, fetchMock } = fakeSearch(0);
    vi.stubGlobal("fetch", fetchMock);
    expect(await searchInvoices("pre-1")).toEqual([]);
    expect(calls).toHaveLength(1);
  });
});
