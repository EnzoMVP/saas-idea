import { describe, expect, it } from "vitest";
import {
  formatOrderMoment,
  newOrdersHeadline,
  nextOrdersSeenAt,
} from "./new-orders";

describe("newOrdersHeadline", () => {
  it("singular e plural", () => {
    expect(newOrdersHeadline(1)).toBe("1 pedido novo desde sua última visita");
    expect(newOrdersHeadline(3)).toBe(
      "3 pedidos novos desde sua última visita",
    );
  });
});

describe("formatOrderMoment", () => {
  // 03/11/2026 15:00 em Brasília (UTC−3)
  const now = new Date("2026-11-03T18:00:00Z");

  it("hoje, ontem e data, no fuso de Brasília", () => {
    expect(formatOrderMoment(new Date("2026-11-03T17:32:00Z"), now)).toBe(
      "hoje, 14:32",
    );
    expect(formatOrderMoment(new Date("2026-11-02T12:05:00Z"), now)).toBe(
      "ontem, 09:05",
    );
    expect(formatOrderMoment(new Date("2026-10-30T21:40:00Z"), now)).toBe(
      "30/10, 18:40",
    );
  });

  it("01:30 UTC ainda é ontem em Brasília", () => {
    expect(formatOrderMoment(new Date("2026-11-03T01:30:00Z"), now)).toBe(
      "ontem, 22:30",
    );
  });
});

describe("nextOrdersSeenAt", () => {
  const current = new Date("2026-11-03T10:00:00Z");
  const now = new Date("2026-11-03T12:00:00Z");

  it("avança até o momento em que a tela foi montada", () => {
    expect(nextOrdersSeenAt(current, "2026-11-03T11:00:00Z", now)).toEqual(
      new Date("2026-11-03T11:00:00Z"),
    );
  });

  it("nunca volta atrás", () => {
    expect(nextOrdersSeenAt(current, "2026-11-03T09:00:00Z", now)).toEqual(
      current,
    );
  });

  it("futuro, inválido ou ausente vira agora", () => {
    expect(nextOrdersSeenAt(current, "2030-01-01T00:00:00Z", now)).toEqual(now);
    expect(nextOrdersSeenAt(current, "ontem", now)).toEqual(now);
    expect(nextOrdersSeenAt(current, null, now)).toEqual(now);
  });
});
