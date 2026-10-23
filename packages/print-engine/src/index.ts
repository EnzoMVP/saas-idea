// API pública do motor de impressão. Funções puras, sem I/O; rodam no navegador e no Node.
// As assinaturas abaixo são o contrato usado pelo editor, pelo 3D e pelo gerador de PDF.

import type {
  BackgroundAdjust,
  ImposePiece,
  PieceGeometry,
  PieceSide,
  PrintSpec,
  Rect,
  SheetLayout,
  SheetSize,
  Size,
} from "./types";

export * from "./presets";
export * from "./types";

const notImplemented = (name: string): never => {
  throw new Error(`print-engine: ${name} ainda não implementado`);
};

/** Geometria de uma peça (frente ou contracapa) a partir do gabarito. */
export function pieceGeometry(
  _spec: PrintSpec,
  _side: PieceSide,
): PieceGeometry {
  return notImplemented("pieceGeometry");
}

/** Retângulo (mm) onde a imagem é desenhada: cover-fit na box + ajuste manual. */
export function coverFitRect(
  _pixelSize: Size,
  _box: Rect,
  _adjust?: BackgroundAdjust,
): Rect {
  return notImplemented("coverFitRect");
}

/** DPI efetivo da imagem desenhada em `drawRect` (menor entre os eixos). */
export function effectiveDpi(_pixelSize: Size, _drawRect: Rect): number {
  return notImplemented("effectiveDpi");
}

/** Verifica se uma peça + marcas de corte cabe na folha do gabarito; sugere A3 quando não cabe em A4. */
export function checkSheetFit(_spec: PrintSpec): {
  fits: boolean;
  suggestedSheet?: SheetSize;
} {
  return notImplemented("checkSheetFit");
}

/** Distribui peças em folhas (permite rotação de 90°), respeitando margem da impressora e espaço das marcas. */
export function impose(
  _pieces: ImposePiece[],
  _spec: PrintSpec,
): SheetLayout[] {
  return notImplemented("impose");
}
