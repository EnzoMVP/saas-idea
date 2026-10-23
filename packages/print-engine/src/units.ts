// Conversões de unidade. Internamente tudo é mm; px e pt só nas bordas (renderização).

import type { Mm } from "./types";

export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;

/** mm → pontos PDF (1 pt = 25,4/72 mm). */
export function mmToPt(mm: Mm): number {
  return (mm / MM_PER_INCH) * PT_PER_INCH;
}

/** Pontos PDF → mm. */
export function ptToMm(pt: number): Mm {
  return (pt / PT_PER_INCH) * MM_PER_INCH;
}

/** mm → pixels numa resolução (DPI). */
export function mmToPx(mm: Mm, dpi: number): number {
  return (mm / MM_PER_INCH) * dpi;
}

/** Pixels → mm numa resolução (DPI). */
export function pxToMm(px: number, dpi: number): Mm {
  return (px / dpi) * MM_PER_INCH;
}
