// Layout de uma caixa de texto de uma linha, em mm. Mesma função no editor e no PDF.
//
// Modelo da caixa: (x, y) = canto superior esquerdo, `width` dada, altura derivada da fonte:
//   altura = (ascendente + descendente) × fontSize + 2 × padding da tarja (se ativa).
// A tarja fica dentro da caixa, então manter a caixa na área segura mantém texto e tarja nela.
// Auto-shrink: se a linha não cabe na largura útil, o tamanho reduz até MIN_FONT_SIZE_MM; abaixo
// disso `overflow = true` (o editor avisa e não deixa salvar/continuar digitando).
// A largura considerada é a união do avanço com a tinta dos glifos (fontes manuscritas costumam
// ter traços que passam do avanço), garantindo que nenhum traço saia da caixa.

import { EPSILON_MM, rectBottom, rectRight } from "../rect";
import {
  MIN_FONT_SIZE_MM,
  type Mm,
  type PieceGeometry,
  type Rect,
  type TextBox,
} from "../types";
import type { PrintFont } from "./font";
import { type PathCommand, toSvgPath } from "./path";

export interface TextLayoutResult {
  /** Tamanho final (em mm) depois do auto-shrink. */
  fontSize: Mm;
  /** O tamanho foi reduzido para caber. */
  shrunk: boolean;
  /** Nem no tamanho mínimo coube — o editor deve avisar e bloquear. */
  overflow: boolean;
  /** Avanço total da linha no tamanho final. */
  textWidth: Mm;
  /** (ascendente + descendente) no tamanho final. */
  lineHeight: Mm;
  ascent: Mm;
  /** Descendente em módulo (positivo). */
  descent: Mm;
  /** Início da caneta (x) e linha de base (y), em mm na printBox. */
  x: Mm;
  y: Mm;
  /** Caixa efetiva (já presa à área segura), altura derivada da fonte. */
  box: Rect;
  /** Linha desenhada (avanço + tinta que sobra, ex.: floreios), altura da fonte. Base do degradê. */
  textRect: Rect;
  /** Contorno dos glifos: atributo `d` de path SVG em mm (coordenadas da peça). */
  path: string;
  /** Mesmos contornos em comandos (para o PDF). */
  commands: PathCommand[];
  /** Retângulo da tarja (se ativa e houver texto). Cantos: `box.plate.radius`. */
  plateRect?: Rect;
}

function platePadding(box: TextBox): Mm {
  return box.plate?.enabled ? Math.max(0, box.plate.padding) : 0;
}

/** Altura da caixa para o tamanho pedido (inclui padding da tarja). */
export function textBoxHeight(box: TextBox, font: PrintFont): Mm {
  const perMm = (font.ascent + font.descent) / font.unitsPerEm;
  return perMm * box.fontSize + 2 * platePadding(box);
}

/** Prende um retângulo dentro de outro (encolhe a largura/altura se for maior). */
export function clampRectInto(r: Rect, container: Rect): Rect {
  const width = Math.min(r.width, container.width);
  const height = Math.min(r.height, container.height);
  const x = Math.min(Math.max(r.x, container.x), rectRight(container) - width);
  const y = Math.min(
    Math.max(r.y, container.y),
    rectBottom(container) - height,
  );
  return { x, y, width, height };
}

/**
 * Mantém a caixa inteira dentro da área segura (arrastar/redimensionar no editor).
 * `measuredHeight` = `textBoxHeight(box, font)`.
 */
export function clampTextBox(
  box: TextBox,
  measuredHeight: Mm,
  geometry: PieceGeometry,
): TextBox {
  const r = clampRectInto(
    { x: box.x, y: box.y, width: box.width, height: measuredHeight },
    geometry.safeBox,
  );
  return { ...box, x: r.x, y: r.y, width: r.width };
}

/** Layout de uma caixa de texto de uma linha (auto-shrink, alinhamento, contornos, tarja). */
export function layoutTextBox(
  box: TextBox,
  font: PrintFont,
  safeBox: Rect,
): TextLayoutResult {
  const upm = font.unitsPerEm;
  const lineFactor = (font.ascent + font.descent) / upm;
  const pad = platePadding(box);
  const requested = Math.max(0, box.fontSize);
  const b = clampRectInto(
    {
      x: box.x,
      y: box.y,
      width: box.width,
      height: lineFactor * requested + 2 * pad,
    },
    safeBox,
  );
  const innerWidth = Math.max(0, b.width - 2 * pad);

  const run = font.shape(box.text);
  const fitLeft = Math.min(0, run.ink?.minX ?? 0) / upm;
  const fitRight = Math.max(run.advance, run.ink?.maxX ?? 0) / upm;
  const fitPerMm = fitRight - fitLeft;

  let size = requested;
  let overflow = false;
  if (fitPerMm * requested > innerWidth + EPSILON_MM) {
    const minimum = Math.min(requested, MIN_FONT_SIZE_MM);
    size = Math.max(innerWidth / fitPerMm, minimum);
    overflow = fitPerMm * size > innerWidth + EPSILON_MM;
  }

  const fitWidth = fitPerMm * size;
  const lineHeight = lineFactor * size;
  const innerX = b.x + pad;
  const fitX =
    box.align === "left"
      ? innerX
      : box.align === "right"
        ? innerX + innerWidth - fitWidth
        : innerX + (innerWidth - fitWidth) / 2;
  const penX = fitX - fitLeft * size;
  // Linha centralizada verticalmente na altura do tamanho pedido: a caixa não "pula" ao encolher.
  const lineTop = b.y + pad + (lineFactor * requested - lineHeight) / 2;
  const ascent = (font.ascent / upm) * size;
  const baseline = lineTop + ascent;

  const k = size / upm;
  const commands: PathCommand[] = [];
  for (const g of run.glyphs) {
    const ox = penX + g.x * k;
    const oy = baseline - g.y * k;
    for (const c of g.commands) {
      if (c.op === "Z") commands.push(c);
      else if (c.op === "C")
        commands.push({
          op: "C",
          x1: ox + c.x1 * k,
          y1: oy - c.y1 * k,
          x2: ox + c.x2 * k,
          y2: oy - c.y2 * k,
          x: ox + c.x * k,
          y: oy - c.y * k,
        });
      else commands.push({ op: c.op, x: ox + c.x * k, y: oy - c.y * k });
    }
  }

  const hasText = box.text.trim().length > 0;
  const result: TextLayoutResult = {
    fontSize: size,
    shrunk: size < requested,
    overflow,
    textWidth: (run.advance / upm) * size,
    lineHeight,
    ascent,
    descent: (font.descent / upm) * size,
    x: penX,
    y: baseline,
    box: b,
    textRect: { x: fitX, y: lineTop, width: fitWidth, height: lineHeight },
    path: toSvgPath(commands),
    commands,
  };
  if (box.plate?.enabled && hasText) {
    result.plateRect = {
      x: fitX - pad,
      y: lineTop - pad,
      width: fitWidth + 2 * pad,
      height: lineHeight + 2 * pad,
    };
  }
  return result;
}
