// Posição de tudo que vai numa folha de impressão (peças, corte, legendas, régua), em mm na folha.
// Puro: o PDF só desenha o que sai daqui, e os testes conferem que nada sai da área imprimível.

import { excessFor, pieceSize } from "./geometry";
import {
  findFreeSpot,
  footprintMargin,
  placedFootprint,
  placedRect,
  placementMatrix,
  printableArea,
} from "./imposition";
import { expandRect, type Matrix, rectBottom } from "./rect";
import {
  type CropMarkStyle,
  DEFAULT_CROP_MARKS,
  type Mm,
  type Placement,
  type PrintSpec,
  type Rect,
  type SheetLayout,
} from "./types";

/** Tamanho do texto da legenda (≈ 6 pt). */
export const LABEL_FONT_SIZE: Mm = 2.1;
/** Comprimento da régua de conferência nas folhas de impressão. */
export const SHEET_RULER_LENGTH: Mm = 50;
/** Caixa ocupada pela régua (traços + números + "mm"). */
export const SHEET_RULER_BLOCK = { width: 58, height: 7 } as const;

export interface SheetPieceSlot {
  placement: Placement;
  /** Coordenadas da peça → folha. */
  matrix: Matrix;
  printRect: Rect;
  trimRect: Rect;
  footprint: Rect;
  /** Onde a legenda cabe: faixa abaixo da printBox, entre as marcas verticais. */
  labelRect: Rect;
}

export interface RulerSlot {
  /** Caixa da régua na folha. */
  rect: Rect;
  /** Vertical = régua girada 90° (lida de baixo para cima). */
  vertical: boolean;
}

export interface SheetSlots {
  printable: Rect;
  pieces: SheetPieceSlot[];
  ruler: RulerSlot | null;
}

/** Calcula a posição de peças, legendas e régua numa folha onde todas as peças seguem `spec`. */
export function sheetSlots(
  layout: SheetLayout,
  spec: PrintSpec,
  marks: CropMarkStyle = DEFAULT_CROP_MARKS,
): SheetSlots {
  const size = pieceSize(spec);
  const e = excessFor(spec);
  const printable = printableArea(layout.sheet, spec.printerMargin);
  const pieces = layout.placements.map((placement): SheetPieceSlot => {
    const printRect = placedRect(placement, size);
    const trimRect = expandRect(printRect, -e);
    return {
      placement,
      matrix: placementMatrix(placement, size),
      printRect,
      trimRect,
      footprint: placedFootprint(placement, size, marks),
      labelRect: {
        x: trimRect.x + 1,
        y: rectBottom(printRect) + 0.8,
        width: trimRect.width - 2,
        height: LABEL_FONT_SIZE * 1.4,
      },
    };
  });
  return { printable, pieces, ruler: placeRuler(printable, pieces, marks) };
}

function placeRuler(
  printable: Rect,
  pieces: SheetPieceSlot[],
  marks: CropMarkStyle,
): RulerSlot | null {
  const occupied = pieces.map((p) => p.footprint);
  const { width, height } = SHEET_RULER_BLOCK;
  const horizontal = findFreeSpot(printable, occupied, { width, height });
  if (horizontal) return { rect: horizontal, vertical: false };
  const vertical = findFreeSpot(printable, occupied, {
    width: height,
    height: width,
  });
  if (vertical) return { rect: vertical, vertical: true };
  // Sem espaço livre: usa a faixa de marcas acima da primeira peça, entre as marcas verticais.
  const band = footprintMargin(marks);
  const first = pieces[0];
  if (first && first.trimRect.width >= width + 3 && band >= height + 0.5) {
    return {
      rect: {
        x: first.trimRect.x + 1.5,
        y: first.printRect.y - band,
        width,
        height,
      },
      vertical: false,
    };
  }
  return null;
}
