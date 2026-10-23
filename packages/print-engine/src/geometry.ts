// Geometria de uma peça (frente ou contracapa). Ver docs/ESPECIFICACAO.md §3.2.

import { insetRect } from "./rect";
import type { Mm, PieceGeometry, PieceSide, PrintSpec, Size } from "./types";

/** Lado físico do arame na peça vista por fora. */
export type BindingEdge = "left" | "right" | "top";

/** Excesso em cada lado: dobra para `hard_wrap`, sangria para os demais. */
export function excessFor(spec: PrintSpec): Mm {
  return spec.coverType === "hard_wrap" ? spec.wrap : spec.bleed;
}

/** Tamanho da printBox (corte + excesso dos dois lados). */
export function pieceSize(spec: PrintSpec): Size {
  const e = excessFor(spec);
  return { width: spec.trimWidth + 2 * e, height: spec.trimHeight + 2 * e };
}

/**
 * Onde fica o arame. Frente: no `bindingSide`. Contracapa vista por fora: `left` vira direita
 * (espelhado); `top` continua no topo.
 */
export function bindingEdge(spec: PrintSpec, side: PieceSide): BindingEdge {
  if (spec.bindingSide === "top") return "top";
  return side === "front" ? "left" : "right";
}

/** Geometria de uma peça (frente ou contracapa) a partir do gabarito. */
export function pieceGeometry(spec: PrintSpec, side: PieceSide): PieceGeometry {
  const e = excessFor(spec);
  const size = pieceSize(spec);
  const printBox = { x: 0, y: 0, width: size.width, height: size.height };
  const trimBox = {
    x: e,
    y: e,
    width: spec.trimWidth,
    height: spec.trimHeight,
  };
  const edge = bindingEdge(spec, side);
  const m = spec.safetyMargin;
  const bindingInset = Math.max(m, spec.bindingZone);
  const safeBox = insetRect(trimBox, {
    left: edge === "left" ? bindingInset : m,
    right: edge === "right" ? bindingInset : m,
    top: edge === "top" ? bindingInset : m,
    bottom: m,
  });
  const z = spec.bindingZone;
  const bindingBox =
    edge === "left"
      ? { x: e, y: e, width: z, height: spec.trimHeight }
      : edge === "right"
        ? { x: e + spec.trimWidth - z, y: e, width: z, height: spec.trimHeight }
        : { x: e, y: e, width: spec.trimWidth, height: z };
  return { side, excess: e, printBox, trimBox, safeBox, bindingBox };
}
