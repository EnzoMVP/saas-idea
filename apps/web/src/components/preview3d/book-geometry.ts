// Medidas do caderno 3D (mm), geradas do gabarito. Puro e testável.
// Referencial "local" (como se o arame fosse sempre à esquerda):
//   x = atravessa a capa (lombada em x = -P/2), y = ao longo da lombada, z = espessura (capa da frente em +z).
// Arame no topo: o mesmo livro local é girado -90° em z (a lombada vai para cima).

import type { PrintSpec } from "@capaki/print-engine";

/** Passo do wire-o 3:1 (furos por polegada). */
export const WIRE_PITCH_MM = 25.4 / 3;

export interface BookDims {
  /** Dimensão perpendicular à lombada. */
  P: number;
  /** Comprimento da lombada. */
  L: number;
  /** Espessura de cada capa (papelão ou capa flexível). */
  board: number;
  /** Espessura do miolo. */
  block: number;
  blockP: number;
  blockL: number;
  /** Distância do furo até a borda da lombada. */
  holeInset: number;
  ringRadius: number;
  wireRadius: number;
  /** Centro dos anéis (eixo de giro da capa), em x local; z = 0. */
  ringCenterX: number;
  /** Posições y (centro de cada par de laços). */
  loops: number[];
  /** Afastamento entre os dois fios de cada laço (wire-o é duplo). */
  strandGap: number;
  /** z do centro de cada peça. */
  frontZ: number;
  backZ: number;
}

export function boardThickness(spec: PrintSpec): number {
  return spec.coverType === "flexible" ? 0.6 : 2.2;
}

export function bookDims(spec: PrintSpec): BookDims {
  const top = spec.bindingSide === "top";
  const P = top ? spec.trimHeight : spec.trimWidth;
  const L = top ? spec.trimWidth : spec.trimHeight;
  const board = boardThickness(spec);
  const block = Math.max(2, spec.blockThickness);
  const holeInset = 5;
  const stack = block + 2 * board;
  const ringRadius = stack / 2 + 3;
  const ringCenterX = -P / 2 + holeInset - ringRadius;
  const margin = 6;
  const usable = L - 2 * margin;
  const count = Math.max(2, Math.floor(usable / WIRE_PITCH_MM) + 1);
  const span = (count - 1) * WIRE_PITCH_MM;
  const loops = Array.from(
    { length: count },
    (_, i) => -span / 2 + i * WIRE_PITCH_MM,
  );
  return {
    P,
    L,
    board,
    block,
    blockP: P - 3,
    blockL: L - 4,
    holeInset,
    ringRadius,
    wireRadius: 0.55,
    ringCenterX,
    loops,
    strandGap: 2.4,
    frontZ: block / 2 + board / 2,
    backZ: -(block / 2 + board / 2),
  };
}

/** Ângulo da capa da frente (giro em y em volta do eixo dos anéis): 0 fechada, -π aberta. */
export const OPEN_ANGLE = -Math.PI * 0.985;
