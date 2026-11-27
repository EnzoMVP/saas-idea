import { describe, expect, it } from "vitest";
import {
  dueWinbackStep,
  isWinbackOfferActive,
  winbackIntroPriceCents,
  winbackOfferExpiry,
} from "./winback";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const t0 = new Date("2026-12-01T12:00:00Z");
const at = (ms: number) => new Date(t0.getTime() + ms);

describe("dueWinbackStep", () => {
  it("nada antes de 1 hora", () => {
    expect(dueWinbackStep(t0, 0, at(59 * 60_000))).toBeNull();
  });
  it("1 hora → e-mail 1, sem oferta", () => {
    expect(dueWinbackStep(t0, 0, at(HOUR))).toMatchObject({
      step: 1,
      offer: false,
    });
  });
  it("já enviado o 1: espera o dia seguinte", () => {
    expect(dueWinbackStep(t0, 1, at(23 * HOUR))).toBeNull();
    expect(dueWinbackStep(t0, 1, at(DAY))?.step).toBe(2);
  });
  it("1 semana e 2 semanas trazem a oferta", () => {
    expect(dueWinbackStep(t0, 2, at(7 * DAY))).toMatchObject({
      step: 3,
      offer: true,
    });
    expect(dueWinbackStep(t0, 3, at(14 * DAY))).toMatchObject({
      step: 4,
      offer: true,
    });
  });
  it("vários vencidos: manda só o mais recente", () => {
    expect(dueWinbackStep(t0, 0, at(8 * DAY))?.step).toBe(3);
  });
  it("depois do último, nada", () => {
    expect(dueWinbackStep(t0, 4, at(20 * DAY))).toBeNull();
  });
  it("contato antigo demais não entra", () => {
    expect(dueWinbackStep(t0, 0, at(22 * DAY))).toBeNull();
  });
});

describe("oferta", () => {
  it("vale 7 dias", () => {
    const exp = winbackOfferExpiry(t0);
    expect(isWinbackOfferActive(exp, at(7 * DAY - 1))).toBe(true);
    expect(isWinbackOfferActive(exp, at(7 * DAY))).toBe(false);
    expect(isWinbackOfferActive(null, t0)).toBe(false);
  });
  it("15% no primeiro mês", () => {
    expect(winbackIntroPriceCents(8990)).toBe(7642);
    expect(winbackIntroPriceCents(15990)).toBe(13592);
    expect(winbackIntroPriceCents(59900)).toBe(50915);
  });
});
