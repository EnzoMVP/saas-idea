// Medidas do caderno 3D (mm), geradas do gabarito e do arame escolhido. Puro e testável.
// Referencial "local" (como se o arame fosse sempre à esquerda):
//   x = atravessa a capa (lombada em x = -P/2), y = ao longo da lombada, z = espessura (capa da frente em +z).
// Arame no topo: o mesmo livro local é girado -90° em z (a lombada vai para cima).

import type { WireSpec } from "@capaki/db/schema";
import type { PrintSpec } from "@capaki/print-engine";

/** Passo do wire-o 3:1 (furos por polegada), o padrão quando o produto não diz o arame. */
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
  /** Wire-o (dois fios por laço) ou espiral (um fio inclinado). */
  wireStyle: WireSpec["style"];
  ringRadius: number;
  wireRadius: number;
  /** Distância entre laços (mm). */
  pitch: number;
  /** Centro dos anéis (eixo de giro da capa), em x local; z = 0. */
  ringCenterX: number;
  /** Posições y (centro de cada laço). */
  loops: number[];
  /** Afastamento entre os dois fios de cada laço (wire-o; 0 na espiral). */
  strandGap: number;
  /** Inclinação de cada volta da espiral (rad; 0 no wire-o). */
  coilTilt: number;
  /** z do centro de cada peça. */
  frontZ: number;
  backZ: number;
}

export function boardThickness(spec: PrintSpec): number {
  return spec.coverType === "flexible" ? 0.6 : 2.2;
}

export function bookDims(spec: PrintSpec, wire?: WireSpec | null): BookDims {
  const top = spec.bindingSide === "top";
  const P = top ? spec.trimHeight : spec.trimWidth;
  const L = top ? spec.trimWidth : spec.trimHeight;
  const board = boardThickness(spec);
  const block = Math.max(2, spec.blockThickness);
  const stack = block + 2 * board;
  const style = wire?.style ?? "wire_o";
  // Furo no meio da área do arame (limitado para caber em capas com área pequena ou grande).
  const holeInset = Math.min(7, Math.max(3, spec.bindingZone * 0.35));
  // O anel tem o diâmetro do arame, mas nunca menor que o necessário para envolver capas + miolo.
  const minRadius = stack / 2 + 1.5;
  const ringRadius = wire
    ? Math.max(wire.diameterMm / 2, minRadius)
    : stack / 2 + 3;
  const pitch = wire ? 25.4 / wire.pitchPerInch : WIRE_PITCH_MM;
  // O laço passa pelo centro dos furos da capa e da contracapa (x = furo, z = ±meio da capa); o trecho
  // que sobra entra no miolo (escondido), como o arame de verdade atravessa as folhas.
  const coverMidZ = block / 2 + board / 2;
  const ringCenterX =
    -P / 2 + holeInset - Math.sqrt(ringRadius ** 2 - coverMidZ ** 2);
  const margin = 6;
  const usable = L - 2 * margin;
  const count = Math.max(2, Math.floor(usable / pitch) + 1);
  const span = (count - 1) * pitch;
  const loops = Array.from({ length: count }, (_, i) => -span / 2 + i * pitch);
  const wireRadius =
    style === "spiral"
      ? Math.min(1.4, Math.max(0.7, ringRadius * 0.08))
      : Math.min(0.9, Math.max(0.45, ringRadius * 0.045));
  return {
    P,
    L,
    board,
    block,
    blockP: P - 3,
    blockL: L - 4,
    holeInset,
    wireStyle: style,
    ringRadius,
    wireRadius,
    pitch,
    ringCenterX,
    loops,
    strandGap: style === "spiral" ? 0 : Math.min(2.4, pitch * 0.3),
    coilTilt:
      style === "spiral" ? Math.atan(pitch / (2 * Math.PI * ringRadius)) : 0,
    frontZ: block / 2 + board / 2,
    backZ: -(block / 2 + board / 2),
  };
}

/** Envelope canguru: bolso colado por dentro da capa da frente (aparece ao abrir), na parte de baixo. */
export function envelopeDims(d: BookDims) {
  // Fora da área do arame: de (furo + 6 mm) até 5 mm da borda de abertura.
  const left = -d.P / 2 + d.holeInset + 6;
  const right = d.P / 2 - 5;
  const height = d.L * 0.4;
  const thickness = 0.8;
  const lipThickness = thickness + 0.6;
  const lipInset = 0.3;
  return {
    width: right - left,
    height,
    thickness,
    /** Borda de cima (mais grossa), afundada `lipInset` em relação ao bolso. */
    lipThickness,
    lipInset,
    /** Quanto o envelope sobe da face de dentro da capa (inclui a borda). */
    depth: thickness / 2 + lipInset + lipThickness / 2,
    /** Centro, em coordenadas locais da capa da frente (x a partir do centro da capa). */
    x: (left + right) / 2,
    y: -d.L / 2 + height / 2 + 5,
  };
}

/** Elástico: faixa paralela à lombada, perto da borda de abertura, abraçando o caderno fechado. */
export function elasticDims(d: BookDims) {
  const width = 7;
  const thickness = 1;
  const outer = d.block / 2 + d.board + thickness / 2;
  return {
    width,
    thickness,
    x: d.P / 2 - 16,
    /** z da faixa da frente (+) e de trás (−). */
    z: outer,
    /** Comprimento das faixas (passa um pouco das bordas de cima e de baixo). */
    length: d.L + 2 * thickness,
    /** Altura das partes que dobram nas bordas de cima e de baixo. */
    edgeHeight: 2 * outer + thickness,
  };
}

/**
 * O elástico abraça o caderno (faixa da frente e dobras visíveis) só com a capa de fato fechada:
 * solta assim que a capa começa a abrir e volta só quando ela termina de fechar.
 * `coverProgress` é o progresso da capa (0 fechada, 1 aberta); `opening` = o passo atual pede capa aberta.
 */
export function elasticWrapped(
  coverProgress: number,
  opening: boolean,
): boolean {
  return !opening && coverProgress <= ELASTIC_CLOSED_EPS;
}

/** Folga do progresso da capa considerada "fechada" para o elástico. */
export const ELASTIC_CLOSED_EPS = 1e-3;

/** Marca-página: fita que sai da borda de baixo do miolo e cai até a mesa. */
export function bookmarkDims(d: BookDims) {
  const width = 6;
  const outside = 30;
  const startY = -d.blockL / 2;
  const startZ = 0;
  const endY = startY - outside;
  const endZ = -(d.block / 2 + d.board) + 0.3;
  const length = Math.hypot(endY - startY, endZ - startZ);
  return {
    width,
    thickness: 0.4,
    x: d.P * 0.18,
    /** Centro e inclinação (giro em x) do trecho que fica para fora. */
    y: (startY + endY) / 2,
    z: (startZ + endZ) / 2,
    length,
    tilt: Math.atan2(endZ - startZ, endY - startY),
  };
}

/** Ângulo da capa da frente (giro em y em volta do eixo dos anéis): 0 fechada, -π aberta. */
export const OPEN_ANGLE = -Math.PI * 0.985;

/** Distância (mm) entre as folhas especiais empilhadas no topo do miolo. */
export const SHEET_GAP_MM = 0.35;

/**
 * Quanto as folhas viradas sobem para deitar por cima do envelope canguru (que fica na face de dentro
 * da capa da frente). Sem envelope, deitam direto na capa.
 */
export function flippedSheetLift(d: BookDims, hasEnvelope: boolean): number {
  return hasEnvelope ? envelopeDims(d).depth + 0.3 : 0;
}

/**
 * Altura de repouso (z local) da folha especial `index` com progresso de virada `progress` (0..1).
 * Virada, a folha espelha em volta do eixo dos anéis: quanto menor o z, mais alto ela fica sobre a capa
 * aberta — por isso o `lift` desce o z conforme ela vira.
 */
export function sheetRestZ(
  d: BookDims,
  index: number,
  progress: number,
  lift: number,
): number {
  return (
    d.block / 2 - (index + 0.5) * SHEET_GAP_MM - lift * easeInOut(progress)
  );
}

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
