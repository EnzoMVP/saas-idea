// Imposição: encaixe das peças nas folhas A4/A3. Ver docs/ESPECIFICACAO.md §3.5.
//
// Estratégia: cada peça ocupa uma "pegada" = printBox + margem de marcas (afastamento + comprimento
// das marcas de corte) em todos os lados. Pegadas nunca se sobrepõem, então peças vizinhas ficam a
// 2 × (afastamento + comprimento) uma da outra e as marcas de uma nunca invadem a arte da outra
// (marcas não são compartilhadas). A legenda de cada peça fica na faixa de marcas abaixo dela.
// Empacotamento por prateleiras (shelf), na ordem recebida, com rotação de 90° quando a orientação
// girada encaixa mais peças por folha.

import { pieceSize } from "./geometry";
import { SHEET_SIZES } from "./presets";
import {
  EPSILON_MM,
  type Matrix,
  rectBottom,
  rectRight,
  rectsOverlap,
} from "./rect";
import {
  type CropMarkStyle,
  DEFAULT_CROP_MARKS,
  type ImposePiece,
  type Mm,
  type Placement,
  type PrintSpec,
  type Rect,
  type SheetLayout,
  type SheetSize,
  type Size,
} from "./types";

/** Altura reservada para a legenda na faixa abaixo da peça (texto ~2 mm + folgas). */
export const LABEL_BAND: Mm = 4;

/** Margem em volta da printBox reservada para marcas de corte e legenda. */
export function footprintMargin(marks: CropMarkStyle = DEFAULT_CROP_MARKS): Mm {
  return Math.max(marks.offset + marks.length, LABEL_BAND);
}

/** Área imprimível da folha (folha − margem da impressora), em mm na folha. */
export function printableArea(sheet: SheetSize, printerMargin: Mm): Rect {
  const s = SHEET_SIZES[sheet];
  return {
    x: printerMargin,
    y: printerMargin,
    width: s.width - 2 * printerMargin,
    height: s.height - 2 * printerMargin,
  };
}

/** Tamanho ocupado na folha (girado troca largura e altura). */
export function placedSize(piece: Size, rotated: boolean): Size {
  return rotated
    ? { width: piece.height, height: piece.width }
    : { width: piece.width, height: piece.height };
}

/** printBox da peça na folha (mm). */
export function placedRect(placement: Placement, piece: Size): Rect {
  const s = placedSize(piece, placement.rotated);
  return { x: placement.x, y: placement.y, width: s.width, height: s.height };
}

/** Pegada (printBox + margem de marcas/legenda) da peça na folha. */
export function placedFootprint(
  placement: Placement,
  piece: Size,
  marks: CropMarkStyle = DEFAULT_CROP_MARKS,
): Rect {
  const r = placedRect(placement, piece);
  const m = footprintMargin(marks);
  return {
    x: r.x - m,
    y: r.y - m,
    width: r.width + 2 * m,
    height: r.height + 2 * m,
  };
}

/**
 * Matriz que leva coordenadas da peça (mm, origem no canto superior esquerdo da printBox) para a folha.
 * Girada = 90° no sentido horário: a borda de cima da peça fica à direita na folha.
 */
export function placementMatrix(placement: Placement, piece: Size): Matrix {
  if (!placement.rotated) {
    return { a: 1, b: 0, c: 0, d: 1, e: placement.x, f: placement.y };
  }
  return {
    a: 0,
    b: 1,
    c: -1,
    d: 0,
    e: placement.x + piece.height,
    f: placement.y,
  };
}

function fitsIn(w: Mm, h: Mm, area: Size): boolean {
  return w <= area.width + EPSILON_MM && h <= area.height + EPSILON_MM;
}

/** Quantas pegadas iguais cabem numa grade da área, numa orientação. */
function gridCount(fw: Mm, fh: Mm, area: Size): number {
  if (!fitsIn(fw, fh, area)) return 0;
  return (
    Math.floor((area.width + EPSILON_MM) / fw) *
    Math.floor((area.height + EPSILON_MM) / fh)
  );
}

/** Verifica se uma peça + marcas de corte + legenda cabe na área imprimível de uma folha. */
export function pieceFitsSheet(
  piece: Size,
  sheet: SheetSize,
  printerMargin: Mm,
  marks: CropMarkStyle = DEFAULT_CROP_MARKS,
): boolean {
  const area = printableArea(sheet, printerMargin);
  const m = footprintMargin(marks);
  const fw = piece.width + 2 * m;
  const fh = piece.height + 2 * m;
  return fitsIn(fw, fh, area) || fitsIn(fh, fw, area);
}

/** Verifica se uma peça + marcas de corte cabe na folha do gabarito; sugere A3 quando não cabe em A4. */
export function checkSheetFit(
  spec: PrintSpec,
  marks: CropMarkStyle = DEFAULT_CROP_MARKS,
): { fits: boolean; suggestedSheet?: SheetSize } {
  const piece = pieceSize(spec);
  if (pieceFitsSheet(piece, spec.sheet, spec.printerMargin, marks))
    return { fits: true };
  if (
    spec.sheet === "A4" &&
    pieceFitsSheet(piece, "A3", spec.printerMargin, marks)
  ) {
    return { fits: false, suggestedSheet: "A3" };
  }
  return { fits: false };
}

/**
 * Distribui peças em folhas (permite rotação de 90°), respeitando margem da impressora e espaço das
 * marcas. Ordem preservada; prateleiras da esquerda para a direita, de cima para baixo. Para cada
 * tamanho de peça escolhe a orientação que encaixa mais cópias por folha (empate: sem girar).
 * Lança erro se alguma peça não cabe na folha (use `checkSheetFit` antes).
 */
export function impose(
  pieces: ImposePiece[],
  spec: PrintSpec,
  marks: CropMarkStyle = DEFAULT_CROP_MARKS,
): SheetLayout[] {
  const area = printableArea(spec.sheet, spec.printerMargin);
  const m = footprintMargin(marks);
  const layouts: SheetLayout[] = [];
  let current: Placement[] = [];
  let cursorX = area.x;
  let shelfY = area.y;
  let shelfHeight = 0;

  const flush = () => {
    if (current.length > 0)
      layouts.push({ sheet: spec.sheet, placements: current });
    current = [];
    cursorX = area.x;
    shelfY = area.y;
    shelfHeight = 0;
  };

  for (const piece of pieces) {
    const fw = piece.width + 2 * m;
    const fh = piece.height + 2 * m;
    if (!fitsIn(fw, fh, area) && !fitsIn(fh, fw, area)) {
      throw new Error(
        `print-engine: peça ${piece.id} (${piece.width} × ${piece.height} mm) não cabe na folha ${spec.sheet}`,
      );
    }
    const preferRotated = gridCount(fh, fw, area) > gridCount(fw, fh, area);
    const orientations = preferRotated ? [true, false] : [false, true];

    const tryPlace = (): boolean => {
      for (const rotated of orientations) {
        const w = rotated ? fh : fw;
        const h = rotated ? fw : fh;
        // Na prateleira atual.
        if (
          cursorX + w <= rectRight(area) + EPSILON_MM &&
          shelfY + h <= rectBottom(area) + EPSILON_MM
        ) {
          current.push({
            pieceId: piece.id,
            x: cursorX + m,
            y: shelfY + m,
            rotated,
          });
          cursorX += w;
          shelfHeight = Math.max(shelfHeight, h);
          return true;
        }
        // Numa prateleira nova.
        const nextY = shelfY + shelfHeight;
        if (
          shelfHeight > 0 &&
          w <= area.width + EPSILON_MM &&
          nextY + h <= rectBottom(area) + EPSILON_MM
        ) {
          shelfY = nextY;
          current.push({
            pieceId: piece.id,
            x: area.x + m,
            y: shelfY + m,
            rotated,
          });
          cursorX = area.x + w;
          shelfHeight = h;
          return true;
        }
      }
      return false;
    };

    if (!tryPlace()) {
      flush();
      tryPlace();
    }
  }
  flush();
  return layouts;
}

/**
 * Procura uma posição livre para um retângulo de `size` dentro de `area` sem sobrepor `occupied`.
 * Varre de baixo para cima e da esquerda para a direita em passos de `step` mm.
 */
export function findFreeSpot(
  area: Rect,
  occupied: Rect[],
  size: Size,
  step: Mm = 1,
): Rect | null {
  const maxX = rectRight(area) - size.width;
  const maxY = rectBottom(area) - size.height;
  for (let y = maxY; y >= area.y - EPSILON_MM; y -= step) {
    for (let x = area.x; x <= maxX + EPSILON_MM; x += step) {
      const candidate = { x, y, width: size.width, height: size.height };
      if (!occupied.some((o) => rectsOverlap(o, candidate))) return candidate;
    }
  }
  return null;
}
