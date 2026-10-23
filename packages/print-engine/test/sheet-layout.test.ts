import { describe, expect, it } from "vitest";
import { pieceGeometry, pieceSize } from "../src/geometry";
import { checkSheetFit, impose } from "../src/imposition";
import { cropMarkSegments } from "../src/marks";
import { testSheetLayout } from "../src/pdf/test-sheet";
import { SIZE_PRESETS } from "../src/presets";
import {
  applyMatrix,
  rectContains,
  rectsOverlap,
  transformRect,
} from "../src/rect";
import { sheetSlots } from "../src/sheet-layout";
import type { CoverType, PrintSpec, Rect } from "../src/types";
import { A5, A6, spec } from "./helpers";

function segmentBox(s: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}): Rect {
  return {
    x: Math.min(s.x1, s.x2),
    y: Math.min(s.y1, s.y2),
    width: Math.abs(s.x2 - s.x1) || 0.01,
    height: Math.abs(s.y2 - s.y1) || 0.01,
  };
}

function checkSheets(s: PrintSpec, copies: number) {
  const size = pieceSize(s);
  const pieces = Array.from({ length: copies * 2 }, (_, i) => ({
    id: String(i),
    ...size,
  }));
  const g = pieceGeometry(s, "front");
  for (const layout of impose(pieces, s)) {
    const slots = sheetSlots(layout, s);
    for (const slot of slots.pieces) {
      expect(rectContains(slots.printable, slot.footprint)).toBe(true);
      expect(rectContains(slot.footprint, slot.labelRect)).toBe(true);
      expect(rectsOverlap(slot.labelRect, slot.printRect)).toBe(false);
      for (const seg of cropMarkSegments(g)) {
        const a = applyMatrix(slot.matrix, seg.x1, seg.y1);
        const b = applyMatrix(slot.matrix, seg.x2, seg.y2);
        const box = segmentBox({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        expect(rectContains(slots.printable, box)).toBe(true);
        expect(rectsOverlap(box, slot.labelRect)).toBe(false);
        for (const other of slots.pieces) {
          expect(rectsOverlap(box, other.printRect)).toBe(false);
        }
      }
      const trim = transformRect(slot.matrix, g.trimBox);
      expect(trim.x).toBeCloseTo(slot.trimRect.x);
      expect(trim.width).toBeCloseTo(slot.trimRect.width);
    }
    expect(slots.ruler).not.toBeNull();
    const ruler = slots.ruler;
    if (ruler) {
      expect(rectContains(slots.printable, ruler.rect)).toBe(true);
      for (const slot of slots.pieces) {
        expect(rectsOverlap(ruler.rect, slot.printRect)).toBe(false);
        expect(rectsOverlap(ruler.rect, slot.labelRect)).toBe(false);
      }
    }
  }
}

describe("sheetSlots", () => {
  const coverTypes: CoverType[] = ["flexible", "hard_flush", "hard_wrap"];
  for (const preset of SIZE_PRESETS) {
    for (const coverType of coverTypes) {
      it(`${preset.label} ${coverType}: tudo dentro da área imprimível, sem sobreposição`, () => {
        const base = spec(preset.trimWidth, preset.trimHeight, coverType);
        const fit = checkSheetFit(base);
        expect(fit.fits || fit.suggestedSheet === "A3").toBe(true);
        const s = fit.fits ? base : { ...base, sheet: "A3" as const };
        checkSheets(s, 3);
      });
    }
  }

  it("A6: régua fora das peças e legenda na faixa de baixo", () => {
    checkSheets(A6, 1);
  });

  it("A5: régua cabe embaixo", () => {
    const pieces = [{ id: "1", ...pieceSize(A5) }];
    const [layout] = impose(pieces, A5);
    if (!layout) throw new Error("sem folha");
    const slots = sheetSlots(layout, A5);
    expect(slots.ruler?.vertical).toBe(false);
  });
});

describe("testSheetLayout", () => {
  for (const preset of SIZE_PRESETS) {
    for (const coverType of ["flexible", "hard_wrap"] as const) {
      it(`${preset.label} ${coverType}: réguas e peça dentro da área imprimível`, () => {
        const s = spec(preset.trimWidth, preset.trimHeight, coverType);
        const layout = testSheetLayout(s);
        const area = {
          x: s.printerMargin,
          y: s.printerMargin,
          width: (layout.sheet === "A4" ? 210 : 297) - 2 * s.printerMargin,
          height: (layout.sheet === "A4" ? 297 : 420) - 2 * s.printerMargin,
        };
        const size = pieceSize(s);
        const footprint = {
          x: layout.pieceOrigin.x - 8,
          y: layout.pieceOrigin.y - 8,
          width: size.width + 16,
          height: size.height + 16,
        };
        expect(rectContains(area, footprint)).toBe(true);
        expect(rectContains(area, layout.horizontalRuler)).toBe(true);
        expect(rectsOverlap(layout.horizontalRuler, footprint)).toBe(false);
        expect(layout.verticalRuler).not.toBeNull();
        if (layout.verticalRuler) {
          expect(rectContains(area, layout.verticalRuler)).toBe(true);
        }
      });
    }
  }

  it("A5 dobra: régua vertical vai para dentro da área segura", () => {
    const s = spec(155, 215, "hard_wrap");
    const layout = testSheetLayout(s);
    const g = pieceGeometry(s, "front");
    const safe = {
      ...g.safeBox,
      x: g.safeBox.x + layout.pieceOrigin.x,
      y: g.safeBox.y + layout.pieceOrigin.y,
    };
    expect(layout.sheet).toBe("A4");
    if (!layout.verticalRuler) throw new Error("sem régua vertical");
    expect(rectContains(safe, layout.verticalRuler)).toBe(true);
    expect(rectsOverlap(layout.verticalRuler, layout.textRect)).toBe(false);
  });

  it("Universitário usa A3", () => {
    expect(testSheetLayout(spec(207, 280)).sheet).toBe("A3");
  });
});
