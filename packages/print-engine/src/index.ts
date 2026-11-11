// API pública do motor de impressão. Funções puras, sem I/O; rodam no navegador e no Node.
// As assinaturas abaixo são o contrato usado pelo editor, pelo 3D e pelo gerador de PDF
// (`@capaki/print-engine/pdf`, só Node).

export {
  clampBackgroundAdjust,
  coverFitRect,
  effectiveDpi,
  isLowDpi,
  maxBackgroundOffset,
  resampledPixelSize,
  targetPixelSize,
} from "./cover-fit";
export {
  type BindingEdge,
  bindingEdge,
  excessFor,
  pieceGeometry,
  pieceSize,
} from "./geometry";
export {
  checkSheetFit,
  findFreeSpot,
  footprintMargin,
  impose,
  LABEL_BAND,
  pieceFitsSheet,
  placedFootprint,
  placedRect,
  placedSize,
  placementMatrix,
  printableArea,
} from "./imposition";
export {
  backCoverLabel,
  COVER_TYPE_LABELS,
  formatMm,
  PIECE_SIDE_LABELS,
} from "./labels";
export {
  cropMarkSegments,
  type RulerTick,
  rulerTicks,
  type Segment,
} from "./marks";
export * from "./presets";
export {
  applyMatrix,
  EPSILON_MM,
  expandRect,
  IDENTITY,
  type Insets,
  insetRect,
  type Matrix,
  multiplyMatrix,
  rectBottom,
  rectContains,
  rectRight,
  rectsOverlap,
  transformRect,
} from "./rect";
export {
  LABEL_FONT_SIZE,
  type RulerSlot,
  SHEET_RULER_BLOCK,
  SHEET_RULER_LENGTH,
  type SheetPieceSlot,
  type SheetSlots,
  sheetSlots,
} from "./sheet-layout";
export { adaptTextBoxes } from "./text/adapt";
export {
  checkFontGlyphs,
  type FontPathCommand,
  loadFont,
  type PrintFont,
  REQUIRED_GLYPHS,
  type ShapedGlyph,
  type ShapedRun,
} from "./text/font";
export {
  type LinearGradient,
  type LinearGradientStop,
  textGradient,
} from "./text/gradient";
export {
  clampRectInto,
  clampTextBox,
  layoutTextBox,
  type TextLayoutResult,
  textBoxHeight,
} from "./text/layout";
export {
  controlBounds,
  type PathCommand,
  roundedRectPath,
  toSvgPath,
} from "./text/path";
export * from "./types";
export {
  MM_PER_INCH,
  mmToPt,
  mmToPx,
  PT_PER_INCH,
  ptToMm,
  pxToMm,
} from "./units";
