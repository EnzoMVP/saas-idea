// Folhas de impressão de um item: peças impostas, marcas de corte, legendas e régua de 50 mm.

import { PIECE_SIDE_LABELS } from "../labels";
import { cropMarkSegments } from "../marks";
import { SHEET_SIZES } from "../presets";
import {
  LABEL_FONT_SIZE,
  SHEET_RULER_LENGTH,
  sheetSlots,
} from "../sheet-layout";
import { DEFAULT_CROP_MARKS, type PieceSide } from "../types";
import type { Canvas } from "./canvas";
import { drawPiece, drawRuler, rulerMatrix } from "./piece";
import { type PreparedItem, parsePieceId } from "./prepare";

export interface PieceLabelInfo {
  orderNumber: string | number;
  /** 1-based. */
  itemIndex: number;
  itemCount: number;
  customerName: string;
}

/** Partes da legenda: `#1234 · item 2/3 · <nome> · frente` (+ `· cópia 1/2` se quantidade > 1). */
export function pieceLabelParts(
  info: PieceLabelInfo,
  side: PieceSide,
  copy: number,
  quantity: number,
): { before: string; name: string; after: string } {
  const copyPart = quantity > 1 ? ` · cópia ${copy}/${quantity}` : "";
  return {
    before: `#${info.orderNumber} · item ${info.itemIndex}/${info.itemCount} · `,
    name: info.customerName.trim(),
    after: ` · ${PIECE_SIDE_LABELS[side]}${copyPart}`,
  };
}

/** Desenha todas as folhas de impressão do item (uma página por folha). */
export function drawItemSheets(
  canvas: Canvas,
  item: PreparedItem,
  info: PieceLabelInfo,
): void {
  const marks = DEFAULT_CROP_MARKS;
  const labelStyle = { size: LABEL_FONT_SIZE, color: "#000000" };
  for (const layout of item.sheets) {
    canvas.addPage(SHEET_SIZES[layout.sheet]);
    const slots = sheetSlots(layout, item.spec, marks);
    for (const slot of slots.pieces) {
      const { copy, side } = parsePieceId(slot.placement.pieceId);
      const piece = side === "front" ? item.front : item.back;
      canvas.withState(() => {
        canvas.transform(slot.matrix);
        drawPiece(canvas, piece);
        canvas.strokeSegments(
          cropMarkSegments(piece.geometry, marks),
          "#000000",
          marks.strokeWidth,
        );
      });
      const parts = pieceLabelParts(info, side, copy, item.input.quantity);
      const fixed = canvas.textWidth(parts.before + parts.after, labelStyle);
      const name = canvas.ellipsize(
        parts.name,
        Math.max(0, slot.labelRect.width - fixed),
        labelStyle,
      );
      const label = canvas.ellipsize(
        parts.before + name + parts.after,
        slot.labelRect.width,
        labelStyle,
      );
      canvas.text(
        label,
        slot.labelRect.x,
        slot.labelRect.y + LABEL_FONT_SIZE * 1.07,
        labelStyle,
      );
    }
    if (slots.ruler) {
      const ruler = slots.ruler;
      canvas.withState(() => {
        canvas.transform(rulerMatrix(ruler.rect, ruler.vertical, 2));
        drawRuler(canvas, {
          length: SHEET_RULER_LENGTH,
          fontSize: 1.6,
          unit: "mm",
        });
      });
    }
  }
}
