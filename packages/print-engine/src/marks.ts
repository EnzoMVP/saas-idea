// Marcas de corte e régua de conferência, em mm. Desenho fica no módulo de PDF.

import { rectBottom, rectRight } from "./rect";
import {
  type CropMarkStyle,
  DEFAULT_CROP_MARKS,
  type Mm,
  type PieceGeometry,
} from "./types";

export interface Segment {
  x1: Mm;
  y1: Mm;
  x2: Mm;
  y2: Mm;
}

/**
 * Marcas de corte nos 4 cantos da trimBox, em coordenadas da peça. Cada canto tem uma marca
 * horizontal (na altura da linha de corte) e uma vertical, começando `offset` mm fora da printBox
 * e com `length` mm de comprimento — nunca tocam a arte.
 */
export function cropMarkSegments(
  geometry: PieceGeometry,
  style: CropMarkStyle = DEFAULT_CROP_MARKS,
): Segment[] {
  const p = geometry.printBox;
  const t = geometry.trimBox;
  const near = style.offset;
  const far = style.offset + style.length;
  const left = p.x;
  const right = rectRight(p);
  const top = p.y;
  const bottom = rectBottom(p);
  const segments: Segment[] = [];
  for (const ty of [t.y, rectBottom(t)]) {
    segments.push({ x1: left - far, y1: ty, x2: left - near, y2: ty });
    segments.push({ x1: right + near, y1: ty, x2: right + far, y2: ty });
  }
  for (const tx of [t.x, rectRight(t)]) {
    segments.push({ x1: tx, y1: top - far, x2: tx, y2: top - near });
    segments.push({ x1: tx, y1: bottom + near, x2: tx, y2: bottom + far });
  }
  return segments;
}

export interface RulerTick {
  /** Distância do início da régua. */
  at: Mm;
  /** Comprimento do traço. */
  length: Mm;
  /** Rótulo (a cada 10 mm). */
  label?: string;
}

/** Traços de uma régua de `length` mm: 1 mm curto, 5 mm médio, 10 mm longo com número. */
export function rulerTicks(length: Mm): RulerTick[] {
  const ticks: RulerTick[] = [];
  for (let mm = 0; mm <= length; mm++) {
    if (mm % 10 === 0) ticks.push({ at: mm, length: 3, label: String(mm) });
    else if (mm % 5 === 0) ticks.push({ at: mm, length: 2 });
    else ticks.push({ at: mm, length: 1.2 });
  }
  return ticks;
}
