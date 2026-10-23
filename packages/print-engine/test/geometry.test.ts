import { describe, expect, it } from "vitest";
import {
  bindingEdge,
  excessFor,
  pieceGeometry,
  pieceSize,
} from "../src/geometry";
import { cropMarkSegments } from "../src/marks";
import { rectsOverlap } from "../src/rect";
import { A5, spec } from "./helpers";

describe("pieceGeometry", () => {
  it("A5 flexível, frente: printBox 161×221, corte com sangria 3, área segura com arame à esquerda", () => {
    const g = pieceGeometry(A5, "front");
    expect(g.side).toBe("front");
    expect(g.excess).toBe(3);
    expect(g.printBox).toEqual({ x: 0, y: 0, width: 161, height: 221 });
    expect(g.trimBox).toEqual({ x: 3, y: 3, width: 155, height: 215 });
    // esquerda: 3 (sangria) + max(5, 15) = 18; direita: 3 + 155 − 5 = 153
    expect(g.safeBox).toEqual({ x: 18, y: 8, width: 135, height: 205 });
    expect(g.bindingBox).toEqual({ x: 3, y: 3, width: 15, height: 215 });
  });

  it("A5 flexível, contracapa: arame espelhado para a direita", () => {
    const g = pieceGeometry(A5, "back");
    expect(g.printBox).toEqual({ x: 0, y: 0, width: 161, height: 221 });
    expect(g.safeBox).toEqual({ x: 8, y: 8, width: 135, height: 205 });
    expect(g.safeBox.x + g.safeBox.width).toBe(143); // 3 + 155 − 15
    expect(g.bindingBox).toEqual({ x: 143, y: 3, width: 15, height: 215 });
  });

  it("frente e contracapa são espelhos horizontais uma da outra", () => {
    const f = pieceGeometry(A5, "front");
    const b = pieceGeometry(A5, "back");
    const w = f.printBox.width;
    expect(b.safeBox.x).toBeCloseTo(w - (f.safeBox.x + f.safeBox.width));
    expect(b.bindingBox.x).toBeCloseTo(
      w - (f.bindingBox.x + f.bindingBox.width),
    );
  });

  it("hard_wrap usa a dobra de 15 mm: printBox 185×245", () => {
    const s = spec(155, 215, "hard_wrap");
    expect(excessFor(s)).toBe(15);
    const g = pieceGeometry(s, "front");
    expect(g.printBox).toEqual({ x: 0, y: 0, width: 185, height: 245 });
    expect(g.trimBox).toEqual({ x: 15, y: 15, width: 155, height: 215 });
    expect(g.safeBox).toEqual({ x: 30, y: 20, width: 135, height: 205 });
    expect(pieceGeometry(s, "back").safeBox).toEqual({
      x: 20,
      y: 20,
      width: 135,
      height: 205,
    });
  });

  it("hard_flush usa a sangria", () => {
    const s = spec(155, 215, "hard_flush");
    expect(pieceSize(s)).toEqual({ width: 161, height: 221 });
  });

  it("arame no topo: topo nas duas peças", () => {
    const s = spec(155, 215, "flexible", { bindingSide: "top" });
    expect(bindingEdge(s, "front")).toBe("top");
    expect(bindingEdge(s, "back")).toBe("top");
    for (const side of ["front", "back"] as const) {
      const g = pieceGeometry(s, side);
      expect(g.safeBox).toEqual({ x: 8, y: 18, width: 145, height: 195 });
      expect(g.bindingBox).toEqual({ x: 3, y: 3, width: 155, height: 15 });
    }
  });

  it("área do arame menor que a margem de segurança: vale a margem", () => {
    const s = spec(155, 215, "flexible", { bindingZone: 3 });
    const g = pieceGeometry(s, "front");
    expect(g.safeBox).toEqual({ x: 8, y: 8, width: 145, height: 205 });
    expect(g.bindingBox.width).toBe(3);
  });

  it("valores decimais", () => {
    const s = spec(112.5, 153.2, "flexible", { bleed: 2.5 });
    const g = pieceGeometry(s, "front");
    expect(g.printBox.width).toBeCloseTo(117.5);
    expect(g.printBox.height).toBeCloseTo(158.2);
    expect(g.safeBox.x).toBeCloseTo(17.5);
  });
});

describe("cropMarkSegments", () => {
  it("8 marcas de 5 mm, alinhadas ao corte, a 3 mm da printBox e fora dela", () => {
    const g = pieceGeometry(A5, "front");
    const segs = cropMarkSegments(g);
    expect(segs).toHaveLength(8);
    for (const s of segs) {
      expect(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)).toBeCloseTo(5);
      const box = {
        x: Math.min(s.x1, s.x2),
        y: Math.min(s.y1, s.y2),
        width: Math.abs(s.x2 - s.x1) || 0.01,
        height: Math.abs(s.y2 - s.y1) || 0.01,
      };
      expect(rectsOverlap(box, g.printBox)).toBe(false);
      const onTrimX = [3, 158].includes(s.x1) && s.x1 === s.x2;
      const onTrimY = [3, 218].includes(s.y1) && s.y1 === s.y2;
      expect(onTrimX || onTrimY).toBe(true);
    }
    expect(segs).toContainEqual({ x1: -8, y1: 3, x2: -3, y2: 3 });
    expect(segs).toContainEqual({ x1: 158, y1: 224, x2: 158, y2: 229 });
  });
});
