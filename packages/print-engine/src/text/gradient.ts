// Degradê do texto: a mesma reta de gradiente para o editor (canvas), o PDF (pdfkit) e a miniatura (SVG).

import type { Mm, Rect, TextBox } from "../types";

export interface LinearGradientStop {
  /** 0..1 ao longo da reta. */
  offset: number;
  colorHex: string;
}

/** Gradiente linear em mm, nas coordenadas da peça (as mesmas dos contornos do texto). */
export interface LinearGradient {
  x1: Mm;
  y1: Mm;
  x2: Mm;
  y2: Mm;
  stops: LinearGradientStop[];
}

/**
 * Reta do degradê de uma caixa sobre a linha desenhada (`TextLayoutResult.textRect`), ou null se a
 * caixa é de cor sólida ou não há linha (texto vazio).
 */
export function textGradient(
  box: Pick<TextBox, "colorHex" | "gradient">,
  textRect: Rect,
): LinearGradient | null {
  const g = box.gradient;
  if (!g || textRect.width <= 0 || textRect.height <= 0) return null;
  const { x, y, width, height } = textRect;
  const midY = y + height / 2;
  const midX = x + width / 2;
  const line =
    g.direction === "vertical"
      ? { x1: midX, y1: y, x2: midX, y2: y + height }
      : g.direction === "diagonal"
        ? { x1: x, y1: y, x2: x + width, y2: y + height }
        : { x1: x, y1: midY, x2: x + width, y2: midY };
  return {
    ...line,
    stops: [
      { offset: 0, colorHex: box.colorHex },
      { offset: 1, colorHex: g.toHex },
    ],
  };
}
