import { DEFAULT_SPEC, type PrintSpec } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  bookDims,
  easeInOut,
  nextStep,
  OPEN_ANGLE,
  SHEET_GAP_MM,
  sheetFlipped,
  sheetProfile,
  WIRE_PITCH_MM,
} from "./book-geometry";

const a5: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "hard_wrap",
};

describe("bookDims", () => {
  it("arame à esquerda: lombada ao longo da altura", () => {
    const d = bookDims(a5);
    expect(d.P).toBe(155);
    expect(d.L).toBe(215);
    expect(d.board).toBeGreaterThan(1);
  });

  it("arame no topo: lombada ao longo da largura", () => {
    const d = bookDims({ ...a5, bindingSide: "top", coverType: "flexible" });
    expect(d.P).toBe(215);
    expect(d.L).toBe(155);
    expect(d.board).toBeLessThan(1);
  });

  it("anéis no passo 3:1, dentro da lombada e centralizados", () => {
    const d = bookDims(a5);
    expect(d.loops.length).toBeGreaterThan(20);
    for (let i = 1; i < d.loops.length; i++)
      expect((d.loops[i] ?? 0) - (d.loops[i - 1] ?? 0)).toBeCloseTo(
        WIRE_PITCH_MM,
      );
    const first = d.loops[0] ?? 0;
    const last = d.loops.at(-1) ?? 0;
    expect(first + last).toBeCloseTo(0);
    expect(last + d.strandGap).toBeLessThan(d.L / 2);
  });

  it("o anel passa pelos furos e envolve capas + miolo", () => {
    const d = bookDims(a5);
    const holeX = -d.P / 2 + d.holeInset;
    // Centro do furo da capa e da contracapa ficam exatamente sobre o laço.
    for (const z of [d.frontZ, d.backZ])
      expect(Math.hypot(holeX - d.ringCenterX, z)).toBeCloseTo(d.ringRadius, 9);
    // O laço fica para fora da lombada.
    expect(d.ringCenterX - d.ringRadius).toBeLessThan(-d.P / 2);
    expect(d.ringRadius * 2).toBeGreaterThan(d.block + 2 * d.board);
    expect(d.frontZ + d.board / 2).toBeLessThan(d.ringRadius);
    expect(d.frontZ).toBeCloseTo(-d.backZ);
  });
});

describe("folhas especiais", () => {
  const d = bookDims(a5);
  const rest = d.block / 2 - SHEET_GAP_MM;

  it("deitada à direita: reta, na altura de repouso, do começo do miolo até a ponta", () => {
    const p = sheetProfile(d, rest, 0, 0, 12);
    expect(p).toHaveLength(13);
    for (const [, z] of p) expect(z).toBeCloseTo(rest, 9);
    expect(p[0]?.[0]).toBeCloseTo(-d.P / 2 + 2.25, 9);
    expect(p[12]?.[0]).toBeCloseTo(-d.P / 2 + 2.25 + d.blockP, 9);
  });

  it("virada: deita à esquerda, acima da capa aberta, sem atravessar o eixo", () => {
    const p = sheetProfile(d, rest, OPEN_ANGLE, 0, 12);
    const coverInner = -d.block / 2; // face de dentro da capa aberta (≈)
    for (const [x, z] of p) {
      expect(x).toBeLessThan(d.ringCenterX + 1);
      expect(z).toBeGreaterThan(coverInner - 0.5);
    }
    expect(p[12]?.[0]).toBeLessThan(-d.P / 2);
  });

  it("no meio da virada a curva nunca entra no miolo (z sempre acima do repouso)", () => {
    for (const t of [0.05, 0.2, 0.5, 0.8]) {
      const a = OPEN_ANGLE * easeInOut(t);
      const p = sheetProfile(d, rest, a, 1.1 * Math.sin(Math.PI * t), 24);
      for (const [x, z] of p)
        if (x > -d.P / 2 + 3) expect(z).toBeGreaterThan(rest - 1e-6);
    }
  });

  it("comprimento da folha não muda com a curva", () => {
    const p = sheetProfile(d, rest, -1.2, 1, 24);
    let len = 0;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1] as [number, number];
      const b = p[i] as [number, number];
      len += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    expect(len).toBeCloseTo(d.blockP, 6);
  });

  it("passos: capa, cada folha, depois fecha", () => {
    expect([0, 1, 2, 3, 4].map((s) => nextStep(s, 3))).toEqual([1, 2, 3, 4, 0]);
    expect(nextStep(1, 0)).toBe(0);
    expect(sheetFlipped(0, 1)).toBe(false);
    expect(sheetFlipped(0, 2)).toBe(true);
    expect(sheetFlipped(1, 2)).toBe(false);
  });

  it("suavização vai de 0 a 1 e é monotônica", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    let prev = -1;
    for (let t = 0; t <= 1; t += 0.05) {
      expect(easeInOut(t)).toBeGreaterThanOrEqual(prev);
      prev = easeInOut(t);
    }
  });
});
