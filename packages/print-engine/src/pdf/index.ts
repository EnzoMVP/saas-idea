// Gerador do PDF de impressão (Node). Entradas são só dados + bytes; saída é o PDF em bytes.
// Ver docs/ESPECIFICACAO.md §3.5 e §3.6.

import type { PrintSpec } from "../types";
import { loadBundledUiFonts } from "./assets";
import { createCanvas } from "./canvas";
import { drawOrderSheet } from "./order-sheet";
import { createFontResolver, type PreparedItem, prepareItem } from "./prepare";
import { drawItemSheets } from "./print-sheets";
import { drawTestSheet } from "./test-sheet";
import type { OrderPdfInput, UiFonts } from "./types";

export { loadBundledUiFonts } from "./assets";
export { jpegComponents, normalizeHex } from "./canvas";
export { formatBrl, formatDateTime } from "./order-sheet";
export {
  createFontResolver,
  type PreparedBackground,
  type PreparedItem,
  type PreparedPiece,
  type PreparedText,
  parsePieceId,
  prepareItem,
} from "./prepare";
export { type PieceLabelInfo, pieceLabelParts } from "./print-sheets";
export {
  TEST_RULER_LENGTH,
  TEST_SHEET_INSTRUCTIONS,
  type TestSheetLayout,
  testSheetLayout,
} from "./test-sheet";
export type * from "./types";

/** Prepara todos os itens (layout, imposição, avisos) — o que o PDF vai desenhar. */
export function prepareOrder(input: OrderPdfInput): PreparedItem[] {
  const resolveFont = createFontResolver(input.assets.fonts);
  return input.items.map((item) => prepareItem(item, resolveFont));
}

function drawSheets(
  canvas: ReturnType<typeof createCanvas>,
  input: OrderPdfInput,
  prepared: PreparedItem[],
  only?: number,
): void {
  prepared.forEach((item, index) => {
    if (only !== undefined && index !== only) return;
    drawItemSheets(canvas, item, {
      orderNumber: input.order.number,
      itemIndex: index + 1,
      itemCount: prepared.length,
      customerName: input.order.customerName,
    });
  });
}

/** PDF do pedido: ficha do pedido + folhas de impressão de todos os itens. */
export async function renderOrderPdf(
  input: OrderPdfInput,
): Promise<Uint8Array> {
  const prepared = prepareOrder(input);
  const canvas = createCanvas({
    title: `Pedido #${input.order.number}`,
    uiFonts: input.uiFonts ?? loadBundledUiFonts(),
    images: input.assets.images,
  });
  drawOrderSheet(canvas, input.order, prepared);
  drawSheets(canvas, input, prepared);
  return canvas.finish();
}

/** PDF alternativo de um item (índice 0-based), só com as folhas de impressão. */
export async function renderItemPdf(
  input: OrderPdfInput,
  itemIndex: number,
): Promise<Uint8Array> {
  if (!input.items[itemIndex]) {
    throw new Error(`print-engine: item ${itemIndex} não existe no pedido`);
  }
  const prepared = prepareOrder(input);
  const canvas = createCanvas({
    title: `Pedido #${input.order.number} · item ${itemIndex + 1}`,
    uiFonts: input.uiFonts ?? loadBundledUiFonts(),
    images: input.assets.images,
  });
  drawSheets(canvas, input, prepared, itemIndex);
  return canvas.finish();
}

/** Folha de teste de calibração para um gabarito. */
export async function renderTestSheetPdf(
  spec: PrintSpec,
  uiFonts?: UiFonts,
): Promise<Uint8Array> {
  const canvas = createCanvas({
    title: "Folha de teste",
    uiFonts: uiFonts ?? loadBundledUiFonts(),
    images: {},
  });
  drawTestSheet(canvas, spec);
  return canvas.finish();
}
