import { describe, expect, it } from "vitest";
import {
  applyAdjustment,
  MAX_ADJUSTMENT,
  normalizeSearch,
  parseCreditAdjustment,
  parseStoreStatusChange,
  validateReason,
} from "./validation";

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

describe("validateReason", () => {
  it("exige ao menos 5 caracteres", () => {
    expect(validateReason("")).toBeDefined();
    expect(validateReason("abcd")).toBeDefined();
    expect(validateReason("abcde")).toBeUndefined();
  });
  it("limita a 500 caracteres", () => {
    expect(validateReason("a".repeat(500))).toBeUndefined();
    expect(validateReason("a".repeat(501))).toBeDefined();
  });
});

describe("parseCreditAdjustment", () => {
  it("adicionar gera delta positivo", () => {
    const r = parseCreditAdjustment(
      form({
        direction: "add",
        amount: "20",
        reason: "  Cortesia de boas-vindas ",
      }),
    );
    expect(r).toEqual({
      ok: true,
      value: { delta: 20, reason: "Cortesia de boas-vindas" },
    });
  });

  it("remover gera delta negativo", () => {
    const r = parseCreditAdjustment(
      form({
        direction: "remove",
        amount: "3",
        reason: "Estorno no Mercado Pago",
      }),
    );
    expect(r.ok && r.value.delta).toBe(-3);
  });

  it("motivo é obrigatório", () => {
    const r = parseCreditAdjustment(
      form({ direction: "add", amount: "5", reason: " " }),
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.reason).toBeTruthy();
  });

  it.each(["0", "-5", "1.5", "abc", "", "1e3"])(
    "quantidade inválida: %s",
    (amount) => {
      const r = parseCreditAdjustment(
        form({ direction: "add", amount, reason: "Motivo válido" }),
      );
      expect(!r.ok && r.errors.amount).toBeTruthy();
    },
  );

  it("respeita o teto por ajuste", () => {
    const ok = parseCreditAdjustment(
      form({
        direction: "add",
        amount: String(MAX_ADJUSTMENT),
        reason: "Motivo válido",
      }),
    );
    expect(ok.ok).toBe(true);
    const tooMuch = parseCreditAdjustment(
      form({
        direction: "add",
        amount: String(MAX_ADJUSTMENT + 1),
        reason: "Motivo válido",
      }),
    );
    expect(tooMuch.ok).toBe(false);
  });

  it("direção precisa ser add/remove", () => {
    const r = parseCreditAdjustment(
      form({ amount: "1", reason: "Motivo válido" }),
    );
    expect(!r.ok && r.errors.direction).toBeTruthy();
  });

  it("acumula todos os erros", () => {
    const r = parseCreditAdjustment(form({}));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual([
        "amount",
        "direction",
        "reason",
      ]);
    }
  });
});

describe("parseStoreStatusChange", () => {
  it("aceita suspender com motivo", () => {
    expect(
      parseStoreStatusChange(
        form({ status: "suspended", reason: "Chargeback indevido" }),
      ),
    ).toEqual({
      ok: true,
      value: { status: "suspended", reason: "Chargeback indevido" },
    });
  });
  it("exige motivo também para reativar", () => {
    const r = parseStoreStatusChange(form({ status: "active", reason: "ok" }));
    expect(!r.ok && r.errors.reason).toBeTruthy();
  });
  it("rejeita status desconhecido", () => {
    const r = parseStoreStatusChange(
      form({ status: "deleted", reason: "Motivo válido" }),
    );
    expect(!r.ok && r.errors.status).toBeTruthy();
  });
});

describe("applyAdjustment", () => {
  it("soma créditos", () => {
    expect(applyAdjustment(10, 2, 5)).toEqual({
      ok: true,
      balance: 15,
      reserved: 2,
    });
  });
  it("remove até o limite do reservado", () => {
    expect(applyAdjustment(10, 2, -8)).toEqual({
      ok: true,
      balance: 2,
      reserved: 2,
    });
  });
  it("não deixa o saldo ficar abaixo do reservado", () => {
    const r = applyAdjustment(10, 2, -9);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain("até 8");
  });
  it("não deixa o saldo ficar negativo", () => {
    expect(applyAdjustment(0, 0, -1).ok).toBe(false);
  });
  it("rejeita delta zero ou fracionado", () => {
    expect(applyAdjustment(10, 0, 0).ok).toBe(false);
    expect(applyAdjustment(10, 0, 1.5).ok).toBe(false);
  });
});

describe("normalizeSearch", () => {
  it("apara, pega o primeiro valor e limita o tamanho", () => {
    expect(normalizeSearch("  ana ")).toBe("ana");
    expect(normalizeSearch(["bia", "x"])).toBe("bia");
    expect(normalizeSearch(undefined)).toBe("");
    expect(normalizeSearch("a".repeat(300))).toHaveLength(100);
  });
});
