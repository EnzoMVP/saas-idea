import { DEFAULT_SPEC, type PrintSpec } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import { bookDims, WIRE_PITCH_MM } from "./book-geometry";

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
    expect(d.ringCenterX + d.ringRadius).toBeCloseTo(holeX);
    expect(d.ringRadius * 2).toBeGreaterThan(d.block + 2 * d.board);
    expect(d.frontZ + d.board / 2).toBeLessThan(d.ringRadius);
    expect(d.frontZ).toBeCloseTo(-d.backZ);
  });
});
