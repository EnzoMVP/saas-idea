import { describe, expect, it } from "vitest";
import { pieceSize } from "../src/geometry";
import {
  checkSheetFit,
  findFreeSpot,
  footprintMargin,
  impose,
  placedFootprint,
  placedRect,
  placementMatrix,
  printableArea,
} from "../src/imposition";
import { rectContains, rectsOverlap, transformRect } from "../src/rect";
import type { ImposePiece, PrintSpec, SheetLayout } from "../src/types";
import { A5, A6, COLEGIAL, spec, UNIVERSITARIO } from "./helpers";

function piecesFor(s: PrintSpec, count: number): ImposePiece[] {
  const size = pieceSize(s);
  return Array.from({ length: count }, (_, i) => ({ id: `p${i}`, ...size }));
}

function assertValid(
  layouts: SheetLayout[],
  pieces: ImposePiece[],
  s: PrintSpec,
) {
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const placedIds = layouts.flatMap((l) => l.placements.map((p) => p.pieceId));
  expect(placedIds).toEqual(pieces.map((p) => p.id));
  const area = printableArea(s.sheet, s.printerMargin);
  for (const layout of layouts) {
    const footprints = layout.placements.map((pl) => {
      const piece = byId.get(pl.pieceId);
      if (!piece) throw new Error("peça desconhecida");
      return placedFootprint(pl, piece);
    });
    for (const f of footprints) expect(rectContains(area, f)).toBe(true);
    for (let i = 0; i < footprints.length; i++) {
      for (let j = i + 1; j < footprints.length; j++) {
        const a = footprints[i];
        const b = footprints[j];
        if (a && b) expect(rectsOverlap(a, b)).toBe(false);
      }
    }
  }
}

describe("checkSheetFit", () => {
  it("A5, A6 e Colegial cabem em A4", () => {
    expect(checkSheetFit(A5)).toEqual({ fits: true });
    expect(checkSheetFit(A6)).toEqual({ fits: true });
    expect(checkSheetFit(COLEGIAL)).toEqual({ fits: true });
    expect(checkSheetFit(spec(155, 215, "hard_wrap"))).toEqual({ fits: true });
  });

  it("Universitário 207×280 precisa de A3", () => {
    expect(checkSheetFit(UNIVERSITARIO)).toEqual({
      fits: false,
      suggestedSheet: "A3",
    });
    expect(checkSheetFit({ ...UNIVERSITARIO, sheet: "A3" })).toEqual({
      fits: true,
    });
  });

  it("preset A4 (217×302) e Colegial com dobra precisam de A3", () => {
    expect(checkSheetFit(spec(217, 302))).toEqual({
      fits: false,
      suggestedSheet: "A3",
    });
    expect(checkSheetFit(spec(177, 245, "hard_wrap"))).toEqual({
      fits: false,
      suggestedSheet: "A3",
    });
  });

  it("maior que A3: não cabe e não sugere nada", () => {
    expect(checkSheetFit(spec(300, 420))).toEqual({ fits: false });
    expect(checkSheetFit({ ...spec(300, 420), sheet: "A3" })).toEqual({
      fits: false,
    });
  });

  it("limite exato: pegada igual à área imprimível cabe", () => {
    const m = footprintMargin();
    // A4 imprimível 204 × 291; pegada = printBox + 2·8
    const s = spec(204 - 2 * m - 6, 291 - 2 * m - 6);
    expect(checkSheetFit(s)).toEqual({ fits: true });
    const over = spec(204 - 2 * m - 6 + 0.1, 291 - 2 * m - 6);
    expect(checkSheetFit(over).fits).toBe(false);
  });

  it("considera a margem da impressora", () => {
    expect(checkSheetFit({ ...COLEGIAL, printerMargin: 3 }).fits).toBe(true);
    expect(checkSheetFit({ ...COLEGIAL, printerMargin: 6 }).fits).toBe(false);
  });
});

describe("impose", () => {
  it("A6: 2 por A4, girado", () => {
    const pieces = piecesFor(A6, 2);
    const layouts = impose(pieces, A6);
    expect(layouts).toHaveLength(1);
    expect(layouts[0]?.sheet).toBe("A4");
    expect(layouts[0]?.placements).toEqual([
      { pieceId: "p0", x: 11, y: 11, rotated: true },
      { pieceId: "p1", x: 11, y: 145, rotated: true },
    ]);
    assertValid(layouts, pieces, A6);
  });

  it("A6 quantidade 3 (6 peças) → 3 folhas", () => {
    const pieces = piecesFor(A6, 6);
    const layouts = impose(pieces, A6);
    expect(layouts.map((l) => l.placements.length)).toEqual([2, 2, 2]);
    assertValid(layouts, pieces, A6);
  });

  it("A5: 1 por A4, sem girar", () => {
    const pieces = piecesFor(A5, 2);
    const layouts = impose(pieces, A5);
    expect(layouts).toHaveLength(2);
    expect(layouts[0]?.placements[0]).toEqual({
      pieceId: "p0",
      x: 11,
      y: 11,
      rotated: false,
    });
    assertValid(layouts, pieces, A5);
  });

  it("Universitário em A3: 1 por folha", () => {
    const s = { ...UNIVERSITARIO, sheet: "A3" as const };
    const pieces = piecesFor(s, 2);
    const layouts = impose(pieces, s);
    expect(layouts).toHaveLength(2);
    expect(layouts.every((l) => l.sheet === "A3")).toBe(true);
    assertValid(layouts, pieces, s);
  });

  it("peças pequenas em grade: 60×80 em A4", () => {
    const pieces = Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      width: 60,
      height: 80,
    }));
    const layouts = impose(pieces, A5);
    // pegada 76×96: 2 colunas × 3 linhas = 6 por folha (girado: 96×76 → 2 × 3 = 6)
    expect(layouts.map((l) => l.placements.length)).toEqual([6, 6]);
    assertValid(layouts, pieces, A5);
  });

  it("tamanhos mistos: sem sobreposição e tudo dentro da área", () => {
    const pieces = [
      { id: "a", width: 118, height: 159 },
      { id: "b", width: 60, height: 40 },
      { id: "c", width: 161, height: 221 },
      { id: "d", width: 30, height: 30 },
      { id: "e", width: 118, height: 159 },
    ];
    const layouts = impose(pieces, A5);
    assertValid(layouts, pieces, A5);
  });

  it("vizinhas ficam a pelo menos 2 × (afastamento + comprimento) uma da outra", () => {
    const pieces = piecesFor(A6, 2);
    const [layout] = impose(pieces, A6);
    const size = pieceSize(A6);
    const [a, b] = layout?.placements ?? [];
    if (!a || !b) throw new Error("esperava 2 peças");
    const ra = placedRect(a, size);
    const rb = placedRect(b, size);
    expect(rb.y - (ra.y + ra.height)).toBeGreaterThanOrEqual(16);
  });

  it("peça grande demais lança erro", () => {
    expect(() => impose(piecesFor(UNIVERSITARIO, 1), UNIVERSITARIO)).toThrow(
      /não cabe/,
    );
  });

  it("placementMatrix leva a printBox para o retângulo ocupado na folha", () => {
    const size = pieceSize(A6);
    for (const rotated of [false, true]) {
      const pl = { pieceId: "x", x: 20, y: 30, rotated };
      const r = transformRect(placementMatrix(pl, size), {
        x: 0,
        y: 0,
        width: size.width,
        height: size.height,
      });
      const expected = placedRect(pl, size);
      expect(r.x).toBeCloseTo(expected.x);
      expect(r.y).toBeCloseTo(expected.y);
      expect(r.width).toBeCloseTo(expected.width);
      expect(r.height).toBeCloseTo(expected.height);
    }
  });
});

describe("findFreeSpot", () => {
  it("acha espaço livre embaixo", () => {
    const area = { x: 0, y: 0, width: 100, height: 100 };
    const spot = findFreeSpot(area, [{ x: 0, y: 0, width: 100, height: 80 }], {
      width: 50,
      height: 10,
    });
    expect(spot).toEqual({ x: 0, y: 90, width: 50, height: 10 });
  });

  it("devolve null sem espaço", () => {
    const area = { x: 0, y: 0, width: 100, height: 100 };
    expect(findFreeSpot(area, [area], { width: 10, height: 10 })).toBeNull();
  });
});
