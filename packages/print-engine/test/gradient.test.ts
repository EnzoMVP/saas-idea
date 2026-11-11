import { describe, expect, it } from "vitest";
import { pieceGeometry } from "../src/geometry";
import { textGradient } from "../src/text/gradient";
import { layoutTextBox } from "../src/text/layout";
import type { GradientDirection, Rect, TextBox } from "../src/types";
import { A5, notoSans } from "./helpers";

const safe = pieceGeometry(A5, "front").safeBox;
const rect: Rect = { x: 10, y: 20, width: 80, height: 12 };

function box(overrides: Partial<TextBox> = {}): TextBox {
  return {
    id: "t",
    text: "Ana Clara",
    fontId: "noto",
    colorHex: "#e8a0b4",
    fontSize: 10,
    x: 30,
    y: 40,
    width: 100,
    align: "center",
    ...overrides,
  };
}

const grad = (direction: GradientDirection, toHex = "#8e44ad") => ({
  gradient: { toHex, direction },
});

describe("textGradient", () => {
  it("sem degradê = null (cor sólida)", () => {
    expect(textGradient(box(), rect)).toBeNull();
  });

  it("linha vazia (largura ou altura zero) = null", () => {
    const b = box(grad("horizontal"));
    expect(textGradient(b, { ...rect, width: 0 })).toBeNull();
    expect(textGradient(b, { ...rect, height: 0 })).toBeNull();
  });

  it("horizontal: da borda esquerda à direita, na altura do meio", () => {
    expect(textGradient(box(grad("horizontal")), rect)).toEqual({
      x1: 10,
      y1: 26,
      x2: 90,
      y2: 26,
      stops: [
        { offset: 0, colorHex: "#e8a0b4" },
        { offset: 1, colorHex: "#8e44ad" },
      ],
    });
  });

  it("vertical: do topo à base, no meio da largura", () => {
    const g = textGradient(box(grad("vertical")), rect);
    expect([g?.x1, g?.y1, g?.x2, g?.y2]).toEqual([50, 20, 50, 32]);
  });

  it("diagonal: canto superior esquerdo → inferior direito", () => {
    const g = textGradient(box(grad("diagonal")), rect);
    expect([g?.x1, g?.y1, g?.x2, g?.y2]).toEqual([10, 20, 90, 32]);
  });

  it("cor inicial = colorHex, final = toHex", () => {
    const g = textGradient(
      box({ colorHex: "#000", ...grad("vertical", "#fff") }),
      rect,
    );
    expect(g?.stops).toEqual([
      { offset: 0, colorHex: "#000" },
      { offset: 1, colorHex: "#fff" },
    ]);
  });
});

describe("layoutTextBox: textRect (base do degradê)", () => {
  const font = notoSans();

  for (const align of ["left", "center", "right"] as const) {
    it(`cobre a linha desenhada (${align})`, () => {
      const l = layoutTextBox(box({ align }), font, safe);
      // Altura = altura da linha; base dentro dela.
      expect(l.textRect.height).toBeCloseTo(l.lineHeight, 9);
      expect(l.textRect.y + l.textRect.height).toBeCloseTo(l.y + l.descent, 9);
      // Começa onde o alinhamento põe a linha e tem pelo menos o avanço do texto.
      expect(l.textRect.width).toBeGreaterThanOrEqual(l.textWidth - 1e-9);
      expect(l.textRect.x).toBeGreaterThanOrEqual(l.box.x - 1e-9);
      expect(l.textRect.x + l.textRect.width).toBeLessThanOrEqual(
        l.box.x + l.box.width + 1e-9,
      );
    });
  }

  it("igual à tarja menos o recuo", () => {
    const pad = 2;
    const l = layoutTextBox(
      box({
        plate: {
          enabled: true,
          colorHex: "#fff",
          opacity: 1,
          radius: 1,
          padding: pad,
        },
      }),
      font,
      safe,
    );
    const p = l.plateRect as Rect;
    expect(l.textRect.x).toBeCloseTo(p.x + pad, 9);
    expect(l.textRect.y).toBeCloseTo(p.y + pad, 9);
    expect(l.textRect.width).toBeCloseTo(p.width - 2 * pad, 9);
    expect(l.textRect.height).toBeCloseTo(p.height - 2 * pad, 9);
  });

  it("encolhido: acompanha o tamanho final, centralizado na altura pedida", () => {
    const l = layoutTextBox(
      box({ text: "Maria Eduarda Souza", width: 60 }),
      font,
      safe,
    );
    expect(l.shrunk).toBe(true);
    expect(l.overflow).toBe(false);
    expect(l.textRect.width).toBeCloseTo(60, 6);
    const requestedHeight = (l.lineHeight / l.fontSize) * 10;
    expect(l.textRect.y - l.box.y).toBeCloseTo(
      (requestedHeight - l.textRect.height) / 2,
      9,
    );
  });

  it("todos os contornos ficam dentro da linha na horizontal (o degradê cobre as letras)", () => {
    const l = layoutTextBox(box({ text: "Júlia" }), font, safe);
    const xs = l.commands.flatMap((c) => ("x" in c ? [c.x] : []));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(l.textRect.x - 1e-6);
    expect(Math.max(...xs)).toBeLessThanOrEqual(
      l.textRect.x + l.textRect.width + 1e-6,
    );
  });
});
