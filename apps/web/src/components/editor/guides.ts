// Guias de impressão desenhadas sobre a peça (mm): excesso (sangria/dobra), linha de corte, margem de
// segurança e área do arame. Puro — usado pelo editor (Konva) e pela prévia 2D (canvas).

import {
  bindingEdge,
  type PieceGeometry,
  type PrintSpec,
  type Rect,
  rectBottom,
  rectRight,
} from "@capaki/print-engine";

export interface GuideShapes {
  /** Faixas entre a printBox e o corte (topo, base, esquerda, direita). */
  excessBands: Rect[];
  excessLabel: "sangria" | "dobra";
  trim: Rect;
  safe: Rect;
  binding: Rect;
  /** O rótulo da área do arame é escrito na vertical quando o arame é lateral. */
  bindingVertical: boolean;
}

export const GUIDE_COLORS = {
  excess: "rgba(255,255,255,0.55)",
  binding: "rgba(71,85,105,0.28)",
  trim: "rgba(15,23,42,0.75)",
  safe: "rgba(225,29,72,0.7)",
  label: "rgba(15,23,42,0.8)",
};

export function guideShapes(
  spec: PrintSpec,
  geometry: PieceGeometry,
): GuideShapes {
  const { printBox: p, trimBox: t } = geometry;
  const excessBands: Rect[] = [
    { x: p.x, y: p.y, width: p.width, height: t.y - p.y },
    {
      x: p.x,
      y: rectBottom(t),
      width: p.width,
      height: rectBottom(p) - rectBottom(t),
    },
    { x: p.x, y: t.y, width: t.x - p.x, height: t.height },
    {
      x: rectRight(t),
      y: t.y,
      width: rectRight(p) - rectRight(t),
      height: t.height,
    },
  ];
  return {
    excessBands,
    excessLabel: spec.coverType === "hard_wrap" ? "dobra" : "sangria",
    trim: t,
    safe: geometry.safeBox,
    binding: geometry.bindingBox,
    bindingVertical: bindingEdge(spec, geometry.side) !== "top",
  };
}
