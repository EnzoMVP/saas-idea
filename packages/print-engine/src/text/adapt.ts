import { pieceSize } from "../geometry";
import type { PrintSpec, TextBox } from "../types";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * O layout de texto é desenhado no tamanho padrão do produto (mm). Em outro tamanho,
 * posições e larguras escalam com a peça e a fonte com a menor das escalas (nunca estica).
 * Usado pela loja (prévia) e pelo servidor (conferência do modelo pronto): mesma conta nos dois.
 */
export function adaptTextBoxes(
  boxes: readonly TextBox[],
  from: PrintSpec,
  to: PrintSpec,
): TextBox[] {
  const a = pieceSize(from);
  const b = pieceSize(to);
  const sx = b.width / a.width;
  const sy = b.height / a.height;
  if (sx === 1 && sy === 1) return boxes.map((t) => ({ ...t }));
  const sf = Math.min(sx, sy);
  return boxes.map((t) => ({
    ...t,
    x: round2(t.x * sx),
    y: round2(t.y * sy),
    width: round2(t.width * sx),
    fontSize: round2(t.fontSize * sf),
    plate: t.plate
      ? {
          ...t.plate,
          radius: round2(t.plate.radius * sf),
          padding: round2(t.plate.padding * sf),
        }
      : undefined,
  }));
}
