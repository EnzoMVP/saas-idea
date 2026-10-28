import type { WireSpec } from "@capaki/db/schema";
import { DEFAULT_SPEC, type PrintSpec } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  bookDims,
  bookmarkDims,
  elasticDims,
  envelopeDims,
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
    expect(d.ringCenterX + d.ringRadius).toBeCloseTo(holeX);
    expect(d.ringRadius * 2).toBeGreaterThan(d.block + 2 * d.board);
    expect(d.frontZ + d.board / 2).toBeLessThan(d.ringRadius);
    expect(d.frontZ).toBeCloseTo(-d.backZ);
  });
});

describe("bookDims com o arame da vendedora", () => {
  const wireO1: WireSpec = {
    style: "wire_o",
    diameterMm: 25.4,
    pitchPerInch: 2,
  };

  it("usa o diâmetro e o passo do arame", () => {
    const d = bookDims(a5, wireO1);
    expect(d.ringRadius).toBeCloseTo(12.7);
    expect(d.pitch).toBeCloseTo(12.7);
    for (let i = 1; i < d.loops.length; i++)
      expect((d.loops[i] ?? 0) - (d.loops[i - 1] ?? 0)).toBeCloseTo(12.7);
    expect(d.strandGap).toBeGreaterThan(0);
    expect(d.coilTilt).toBe(0);
  });

  it("arame fino demais para o miolo cresce até envolver capas + miolo", () => {
    const d = bookDims(a5, { ...wireO1, diameterMm: 6.4, pitchPerInch: 3 });
    expect(d.ringRadius * 2).toBeGreaterThan(d.block + 2 * d.board);
  });

  it("espiral: um fio só, inclinado pelo passo", () => {
    const d = bookDims(a5, {
      style: "spiral",
      diameterMm: 25.4,
      pitchPerInch: 4,
    });
    expect(d.wireStyle).toBe("spiral");
    expect(d.strandGap).toBe(0);
    expect(d.coilTilt).toBeGreaterThan(0);
    expect(d.coilTilt).toBeLessThan(0.2);
    expect(d.pitch).toBeCloseTo(6.35);
  });

  it("o furo acompanha a área do arame", () => {
    expect(bookDims({ ...a5, bindingZone: 10 }).holeInset).toBeCloseTo(3.5);
    expect(bookDims({ ...a5, bindingZone: 30 }).holeInset).toBe(7);
  });
});

describe("acessórios", () => {
  const d = bookDims(a5);

  it("envelope fica dentro da capa, fora da área do arame, na parte de baixo", () => {
    const e = envelopeDims(d);
    expect(e.x - e.width / 2).toBeGreaterThan(-d.P / 2 + d.holeInset);
    expect(e.x + e.width / 2).toBeLessThan(d.P / 2);
    expect(e.y - e.height / 2).toBeGreaterThan(-d.L / 2);
    expect(e.y).toBeLessThan(0);
  });

  it("elástico abraça o caderno perto da borda de abertura", () => {
    const e = elasticDims(d);
    expect(e.x).toBeGreaterThan(0);
    expect(e.x + e.width / 2).toBeLessThan(d.P / 2);
    expect(e.z).toBeGreaterThan(d.frontZ + d.board / 2);
    expect(e.length).toBeGreaterThan(d.L);
  });

  it("marca-página sai por baixo do miolo e desce até a mesa", () => {
    const b = bookmarkDims(d);
    expect(b.y).toBeLessThan(-d.blockL / 2);
    expect(b.z).toBeLessThan(0);
    expect(b.length).toBeGreaterThan(30);
    expect(Math.sin(b.tilt)).toBeLessThan(0);
  });
});
