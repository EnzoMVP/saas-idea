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
  // O laço passa pelo centro dos furos da capa e da contracapa (x = furo, z = ±meio da capa); o trecho
  // que sobra entra no miolo (escondido), como o arame de verdade atravessa as folhas.
  const coverMidZ = block / 2 + board / 2;
  const ringCenterX =
    -P / 2 + holeInset - Math.sqrt(ringRadius ** 2 - coverMidZ ** 2);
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

/** Distância (mm) entre as folhas especiais empilhadas no topo do miolo. */
export const SHEET_GAP_MM = 0.35;

/** Suavização das viradas (entra e sai devagar). */
export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/**
 * Passos do 3D: 0 fechado, 1 capa aberta, 1 + k com k folhas especiais viradas (até todas). Depois do
 * último, volta a 0 (fecha tudo).
 */
export function nextStep(step: number, layers: number): number {
  return step >= layers + 1 ? 0 : step + 1;
}

/** A folha especial `index` já foi virada (está deitada à esquerda) neste passo. */
export function sheetFlipped(index: number, step: number): boolean {
  return index < step - 1;
}

/**
 * Perfil (x, z) de uma folha virando em volta do eixo dos anéis, no referencial local do livro, com
 * `segments + 1` pontos da lombada até a ponta.
 * - `restZ`: altura da folha deitada sobre o miolo.
 * - `angle`: giro da base da folha (0 deitada à direita, OPEN_ANGLE deitada à esquerda).
 * - `curl`: quanto a ponta vai à frente da base (folha curvada no meio da virada); 0 = folha reta.
 * A ponta nunca passa do ângulo aberto nem volta para dentro do miolo.
 */
export function sheetProfile(
  dims: BookDims,
  restZ: number,
  angle: number,
  curl: number,
  segments: number,
): [number, number][] {
  const startX = -dims.P / 2 + 2.25;
  const width = dims.blockP;
  const bx = startX - dims.ringCenterX;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Giro em y: x' = x cos + z sin; z' = -x sin + z cos.
  let x = dims.ringCenterX + bx * cos + restZ * sin;
  let z = -bx * sin + restZ * cos;
  const out: [number, number][] = [[x, z]];
  const ds = width / segments;
  for (let i = 0; i < segments; i++) {
    const s = (i + 0.5) / segments;
    const a = Math.min(0, Math.max(OPEN_ANGLE, angle - curl * s ** 1.6));
    x += Math.cos(a) * ds;
    z += -Math.sin(a) * ds;
    out.push([x, z]);
  }
  return out;
}
