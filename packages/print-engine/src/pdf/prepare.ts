// Modelo de um item pronto para desenhar: geometria, enquadramento, layout dos textos, imposição e
// avisos. Puro (sem PDFKit), então dá para testar sem gerar PDF.

import { coverFitRect, effectiveDpi } from "../cover-fit";
import { pieceGeometry, pieceSize } from "../geometry";
import { checkSheetFit, impose } from "../imposition";
import { PIECE_SIDE_LABELS } from "../labels";
import { checkFontGlyphs, loadFont, type PrintFont } from "../text/font";
import { layoutTextBox, type TextLayoutResult } from "../text/layout";
import {
  type BackgroundAdjust,
  LOW_DPI_THRESHOLD,
  type PieceGeometry,
  type PieceSide,
  type PrintSpec,
  type Rect,
  type SheetLayout,
  type Size,
  type TextBox,
} from "../types";
import type { OrderItemInput, PdfAssets } from "./types";

export type PreparedBackground =
  | {
      kind: "image";
      imageKey: string;
      pixelSize: Size;
      drawRect: Rect;
      dpi: number;
    }
  | { kind: "solid"; colorHex: string };

export interface PreparedText {
  box: TextBox;
  layout: TextLayoutResult;
  fontName: string;
}

export interface PreparedPiece {
  side: PieceSide;
  geometry: PieceGeometry;
  background: PreparedBackground;
  texts: PreparedText[];
}

export interface PreparedItem {
  input: OrderItemInput;
  /** Gabarito efetivo (folha trocada para A3 quando a peça não cabe em A4). */
  spec: PrintSpec;
  front: PreparedPiece;
  back: PreparedPiece;
  /** Folhas com `quantidade × (frente + verso)` peças; ids `"<cópia>:front|back"`. */
  sheets: SheetLayout[];
  warnings: string[];
}

/** Resolve e memoriza as fontes por `fontId`. */
export function createFontResolver(
  fonts: PdfAssets["fonts"],
): (fontId: string) => PrintFont {
  const cache = new Map<string, PrintFont>();
  return (fontId) => {
    const cached = cache.get(fontId);
    if (cached) return cached;
    const src = fonts[fontId];
    if (!src) throw new Error(`print-engine: fonte "${fontId}" não fornecida`);
    const font =
      src instanceof Uint8Array || src instanceof ArrayBuffer
        ? loadFont(src)
        : src;
    cache.set(fontId, font);
    return font;
  };
}

function imageBackground(
  imageKey: string,
  pixelSize: Size,
  geometry: PieceGeometry,
  adjust: BackgroundAdjust | undefined,
): PreparedBackground {
  const drawRect = coverFitRect(pixelSize, geometry.printBox, adjust);
  return {
    kind: "image",
    imageKey,
    pixelSize,
    drawRect,
    dpi: effectiveDpi(pixelSize, drawRect),
  };
}

function frontBackground(
  item: OrderItemInput,
  geometry: PieceGeometry,
): PreparedBackground {
  const bg = item.design.background;
  switch (bg.kind) {
    case "art":
      return imageBackground(bg.artId, bg.pixelSize, geometry, bg.adjust);
    case "upload":
      return imageBackground(bg.uploadId, bg.pixelSize, geometry, bg.adjust);
    case "solid":
      return { kind: "solid", colorHex: bg.colorHex };
  }
}

function backBackground(
  item: OrderItemInput,
  geometry: PieceGeometry,
): PreparedBackground {
  const back = item.design.backCover;
  switch (back.kind) {
    case "same_as_front":
      return frontBackground(item, geometry);
    case "art":
      return imageBackground(back.artId, back.pixelSize, geometry, back.adjust);
    case "solid":
      return { kind: "solid", colorHex: back.colorHex };
  }
}

function lowDpiWarning(piece: PreparedPiece): string | null {
  const bg = piece.background;
  if (bg.kind !== "image" || bg.dpi >= LOW_DPI_THRESHOLD) return null;
  return `Imagem em baixa resolução (${PIECE_SIDE_LABELS[piece.side]}: ${Math.floor(bg.dpi)} DPI)`;
}

/** Escolhe a folha: a do gabarito, ou A3 quando a peça não cabe em A4. */
function effectiveSpec(spec: PrintSpec, warnings: string[]): PrintSpec {
  const fit = checkSheetFit(spec);
  if (fit.fits) return spec;
  if (fit.suggestedSheet) {
    warnings.push(
      `Peça não cabe em ${spec.sheet} com as marcas de corte: impressa em ${fit.suggestedSheet}`,
    );
    return { ...spec, sheet: fit.suggestedSheet };
  }
  throw new Error(
    `print-engine: peça ${spec.trimWidth} × ${spec.trimHeight} mm não cabe nem em A3`,
  );
}

/** Prepara um item: geometria, fundos, textos (só na frente), imposição e avisos. */
export function prepareItem(
  item: OrderItemInput,
  resolveFont: (fontId: string) => PrintFont,
): PreparedItem {
  const warnings: string[] = [];
  const spec = effectiveSpec(item.spec, warnings);
  const frontGeometry = pieceGeometry(spec, "front");
  const backGeometry = pieceGeometry(spec, "back");

  const texts = item.design.textBoxes.map((box): PreparedText => {
    const font = resolveFont(box.fontId);
    const layout = layoutTextBox(box, font, frontGeometry.safeBox);
    const fontName = font.familyName || box.fontId;
    if (layout.overflow) {
      warnings.push(
        `Texto "${box.text}" não coube na caixa nem no tamanho mínimo`,
      );
    }
    const missing = checkFontGlyphs(font, box.text.replace(/\s/g, ""));
    if (missing.length > 0) {
      warnings.push(
        `Fonte "${fontName}" não tem os caracteres ${missing.join(" ")} (texto "${box.text}")`,
      );
    }
    return { box, layout, fontName };
  });

  const front: PreparedPiece = {
    side: "front",
    geometry: frontGeometry,
    background: frontBackground(item, frontGeometry),
    texts,
  };
  const back: PreparedPiece = {
    side: "back",
    geometry: backGeometry,
    background: backBackground(item, backGeometry),
    texts: [],
  };

  const frontWarning = lowDpiWarning(front);
  if (frontWarning) warnings.push(frontWarning);
  if (item.design.backCover.kind === "art") {
    const backWarning = lowDpiWarning(back);
    if (backWarning) warnings.push(backWarning);
  }
  warnings.push(...(item.warnings ?? []));

  const size = pieceSize(spec);
  const quantity = Math.max(0, Math.floor(item.quantity));
  const pieces = Array.from({ length: quantity }, (_, copy) =>
    (["front", "back"] as const).map((side) => ({
      id: `${copy + 1}:${side}`,
      ...size,
    })),
  ).flat();

  return {
    input: item,
    spec,
    front,
    back,
    sheets: impose(pieces, spec),
    warnings,
  };
}

/** Lê o id de peça gerado por `prepareItem`. */
export function parsePieceId(id: string): { copy: number; side: PieceSide } {
  const [copy, side] = id.split(":");
  return { copy: Number(copy), side: side === "back" ? "back" : "front" };
}
