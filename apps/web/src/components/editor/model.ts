// Modelo de desenho de uma peça (frente/contracapa), em mm. Puro: o editor (Konva), a prévia 2D (canvas),
// as texturas do 3D e os testes usam exatamente isto. O texto da cliente NUNCA é desenhado pelo navegador:
// sai de `layoutTextBox` (fontkit), a mesma função que o PDF (`prepareItem`) usa — paridade exata.

import {
  type BackgroundAdjust,
  type CoverDesign,
  checkFontGlyphs,
  coverFitRect,
  effectiveDpi,
  LOW_DPI_THRESHOLD,
  layoutTextBox,
  type PieceGeometry,
  type PieceSide,
  type PrintFont,
  type PrintSpec,
  pieceGeometry,
  type Rect,
  roundedRectPath,
  type Size,
  type TextBox,
  type TextLayoutResult,
  toSvgPath,
} from "@capaki/print-engine";
import type { EditorWarning } from "./contract";

export type FontLookup = (fontId: string) => PrintFont | undefined;

export type ModelBackground =
  | {
      kind: "image";
      /** artId ou uploadId (chave em `images`). */
      imageKey: string;
      pixelSize: Size;
      drawRect: Rect;
      dpi: number;
    }
  | { kind: "solid"; colorHex: string };

export interface ModelText {
  box: TextBox;
  /** null enquanto a fonte não carregou. */
  layout: TextLayoutResult | null;
  /** `d` do path SVG (mm) da tarja, se ativa. Mesmo contorno que o PDF desenha. */
  platePath: string | null;
  /** Caracteres do texto que a fonte não tem. */
  missing: string[];
}

export interface CoverModel {
  side: PieceSide;
  geometry: PieceGeometry;
  background: ModelBackground;
  texts: ModelText[];
}

function imageBackground(
  imageKey: string,
  pixelSize: Size,
  geometry: PieceGeometry,
  adjust: BackgroundAdjust | undefined,
): ModelBackground {
  const drawRect = coverFitRect(pixelSize, geometry.printBox, adjust);
  return {
    kind: "image",
    imageKey,
    pixelSize,
    drawRect,
    dpi: effectiveDpi(pixelSize, drawRect),
  };
}

/** Fundo da frente (igual ao `prepareItem` do PDF). */
export function frontBackground(
  design: CoverDesign,
  geometry: PieceGeometry,
): ModelBackground {
  const bg = design.background;
  switch (bg.kind) {
    case "art":
      return imageBackground(bg.artId, bg.pixelSize, geometry, bg.adjust);
    case "upload":
      return imageBackground(bg.uploadId, bg.pixelSize, geometry, bg.adjust);
    case "solid":
      return { kind: "solid", colorHex: bg.colorHex };
  }
}

/** Fundo da contracapa: "igual à capa" (sem textos), arte própria ou cor sólida. */
export function backBackground(
  design: CoverDesign,
  geometry: PieceGeometry,
): ModelBackground {
  const back = design.backCover;
  switch (back.kind) {
    case "same_as_front":
      return frontBackground(design, geometry);
    case "art":
      return imageBackground(back.artId, back.pixelSize, geometry, back.adjust);
    case "solid":
      return { kind: "solid", colorHex: back.colorHex };
  }
}

/** Layout de uma caixa (null sem fonte). */
export function modelText(
  box: TextBox,
  font: PrintFont | undefined,
  geometry: PieceGeometry,
): ModelText {
  if (!font) return { box, layout: null, platePath: null, missing: [] };
  const layout = layoutTextBox(box, font, geometry.safeBox);
  const platePath =
    box.plate?.enabled && layout.plateRect
      ? toSvgPath(roundedRectPath(layout.plateRect, box.plate.radius))
      : null;
  const missing = checkFontGlyphs(font, box.text.replace(/\s/g, ""));
  return { box, layout, platePath, missing };
}

/** Tudo o que precisa ser desenhado numa peça. Contracapa não leva texto (spec §3.4). */
export function buildCoverModel(
  spec: PrintSpec,
  design: CoverDesign,
  side: PieceSide,
  fontFor: FontLookup,
): CoverModel {
  const geometry = pieceGeometry(spec, side);
  if (side === "back") {
    return {
      side,
      geometry,
      background: backBackground(design, geometry),
      texts: [],
    };
  }
  return {
    side,
    geometry,
    background: frontBackground(design, geometry),
    texts: design.textBoxes.map((box) =>
      modelText(box, fontFor(box.fontId), geometry),
    ),
  };
}

/** Avisos para a tela (DPI baixo, texto que não cabe, caracteres que a fonte não tem). */
export function collectWarnings(
  front: CoverModel,
  back?: CoverModel,
): EditorWarning[] {
  const warnings: EditorWarning[] = [];
  const dpis = [front.background, back?.background].flatMap((bg) =>
    bg?.kind === "image" ? [bg.dpi] : [],
  );
  if (dpis.length > 0) {
    const dpi = Math.min(...dpis);
    if (dpi < LOW_DPI_THRESHOLD)
      warnings.push({ kind: "low_dpi", dpi: Math.floor(dpi) });
  }
  for (const t of front.texts) {
    if (t.layout?.overflow)
      warnings.push({ kind: "text_overflow", textBoxId: t.box.id });
    if (t.missing.length > 0)
      warnings.push({
        kind: "missing_glyphs",
        textBoxId: t.box.id,
        chars: t.missing,
      });
  }
  return warnings;
}

export function sameWarnings(a: EditorWarning[], b: EditorWarning[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Mensagem PT-BR de um aviso. */
export function warningMessage(
  w: EditorWarning,
  boxText: (id: string) => string,
): string {
  switch (w.kind) {
    case "low_dpi":
      return `A imagem está com resolução baixa (${w.dpi} DPI) e pode sair borrada na impressão. Se puder, use uma foto maior.`;
    case "text_overflow":
      return `O texto “${boxText(w.textBoxId)}” não cabe na caixa. Aumente a caixa ou encurte o texto.`;
    case "missing_glyphs":
      return `A fonte escolhida não tem ${w.chars.join(" ")} (em “${boxText(w.textBoxId)}”). Escolha outra fonte.`;
  }
}
