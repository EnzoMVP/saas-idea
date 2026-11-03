import type { WireSpec } from "@capaki/db/schema";
import { DEFAULT_SPEC, type PrintSpec } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  bookDims,
  bookmarkDims,
  easeInOut,
  elasticDims,
  elasticWrapped,
  envelopeDims,
  flippedSheetLift,
  nextStep,
  OPEN_ANGLE,
  SHEET_GAP_MM,
  sheetFlipped,
  sheetProfile,
  sheetRestZ,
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

  it("o laço do arame escolhido também passa pelos furos da capa e da contracapa", () => {
    const wires: WireSpec[] = [
      wireO1,
      { ...wireO1, diameterMm: 6.4, pitchPerInch: 3 },
    ];
    for (const w of wires) {
      const d = bookDims(a5, w);
      const holeX = -d.P / 2 + d.holeInset;
      for (const z of [d.frontZ, d.backZ])
        expect(Math.hypot(holeX - d.ringCenterX, z)).toBeCloseTo(
          d.ringRadius,
          9,
        );
    }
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

  it("folhas viradas deitam por cima do envelope da capa aberta (não atravessam)", () => {
    const e = envelopeDims(d);
    const lift = flippedSheetLift(d, true);
    // Topo do envelope (face que a cliente vê), na capa aberta: reta girada em volta dos anéis.
    const cos = Math.cos(OPEN_ANGLE);
    const sin = Math.sin(OPEN_ANGLE);
    const rot = (u: number, z: number): [number, number] => [
      d.ringCenterX + (u - d.ringCenterX) * cos + z * sin,
      -(u - d.ringCenterX) * sin + z * cos,
    ];
    const surfZ = d.block / 2 - e.depth;
    const [ax, az] = rot(e.x - e.width / 2, surfZ);
    const [bx, bz] = rot(e.x + e.width / 2, surfZ);
    const envelopeTop = (x: number) => az + ((x - ax) / (bx - ax)) * (bz - az);
    const [lo, hi] = [Math.min(ax, bx), Math.max(ax, bx)];
    for (let i = 0; i < 3; i++) {
      const profile = sheetProfile(
        d,
        sheetRestZ(d, i, 1, lift),
        OPEN_ANGLE,
        0,
        24,
      );
      let checked = 0;
      for (const [x, z] of profile) {
        if (x < lo || x > hi) continue;
        checked++;
        expect(z).toBeGreaterThan(envelopeTop(x));
      }
      expect(checked).toBeGreaterThan(0);
    }
    // Sem envelope não sobe; deitada à direita (progresso 0) fica no lugar de sempre.
    expect(flippedSheetLift(d, false)).toBe(0);
    expect(sheetRestZ(d, 0, 0, lift)).toBeCloseTo(
      d.block / 2 - SHEET_GAP_MM / 2,
    );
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

describe("elasticWrapped", () => {
  it("fechado e parado: abraça o caderno", () => {
    expect(elasticWrapped(0, false)).toBe(true);
  });

  it("solta já no primeiro quadro da abertura (capa ainda em 0)", () => {
    expect(elasticWrapped(0, true)).toBe(false);
    expect(elasticWrapped(0.01, true)).toBe(false);
    expect(elasticWrapped(1, true)).toBe(false);
  });

  it("fechando: só volta quando a capa termina de fechar", () => {
    for (const p of [1, 0.8, 0.5, 0.2, 0.05, 0.01]) {
      expect(elasticWrapped(p, false)).toBe(false);
    }
    expect(elasticWrapped(0, false)).toBe(true);
  });

  it("simulação de quadros: nenhum quadro com a capa aberta mostra o elástico abraçando", () => {
    let progress = 1;
    const frames: boolean[] = [];
    while (progress > 0) {
      progress = Math.max(0, progress - 1 / 48);
      const wrapped = elasticWrapped(progress, false);
      if (wrapped) expect(progress).toBe(0);
      frames.push(wrapped);
    }
    expect(frames.at(-1)).toBe(true);
    expect(frames.filter(Boolean)).toHaveLength(1);
  });
});
