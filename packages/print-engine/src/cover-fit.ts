// Enquadramento da imagem de fundo (cover-fit + ajuste manual) e DPI. Ver docs/ESPECIFICACAO.md §3.3.

import {
  type BackgroundAdjust,
  LOW_DPI_THRESHOLD,
  type Mm,
  OUTPUT_DPI,
  type Rect,
  type Size,
} from "./types";
import { MM_PER_INCH } from "./units";

/** Escala (mm por pixel) do cover-fit puro: a imagem cobre a box inteira. */
function coverScale(pixelSize: Size, box: Rect): number {
  return Math.max(box.width / pixelSize.width, box.height / pixelSize.height);
}

function clamp(v: number, min: number, max: number): number {
  // `+ 0` normaliza −0 para 0 (estado do editor comparável/serializável).
  return Math.min(max, Math.max(min, v)) + 0;
}

/**
 * Normaliza um ajuste manual: zoom >= 1 e deslocamento limitado para que a imagem continue
 * cobrindo a box inteira. O editor deve usar isto ao arrastar/zoom para manter o estado válido.
 */
export function clampBackgroundAdjust(
  pixelSize: Size,
  box: Rect,
  adjust?: BackgroundAdjust,
): BackgroundAdjust {
  const zoom = Math.max(
    1,
    Number.isFinite(adjust?.zoom) ? (adjust?.zoom ?? 1) : 1,
  );
  const s = coverScale(pixelSize, box) * zoom;
  const maxDx = (pixelSize.width * s - box.width) / 2;
  const maxDy = (pixelSize.height * s - box.height) / 2;
  return {
    zoom,
    offsetX: clamp(adjust?.offsetX ?? 0, -maxDx, maxDx),
    offsetY: clamp(adjust?.offsetY ?? 0, -maxDy, maxDy),
  };
}

/**
 * Retângulo (mm) onde a imagem é desenhada: cover-fit na box (centralizado, corta o excesso),
 * zoom em torno do centro e deslocamento do centro — sempre limitado para não deixar área sem imagem.
 */
export function coverFitRect(
  pixelSize: Size,
  box: Rect,
  adjust?: BackgroundAdjust,
): Rect {
  const a = clampBackgroundAdjust(pixelSize, box, adjust);
  const s = coverScale(pixelSize, box) * a.zoom;
  const width = pixelSize.width * s;
  const height = pixelSize.height * s;
  const cx = box.x + box.width / 2 + a.offsetX;
  const cy = box.y + box.height / 2 + a.offsetY;
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}

/** DPI efetivo da imagem desenhada em `drawRect` (menor entre os eixos). */
export function effectiveDpi(pixelSize: Size, drawRect: Rect): number {
  return Math.min(
    pixelSize.width / (drawRect.width / MM_PER_INCH),
    pixelSize.height / (drawRect.height / MM_PER_INCH),
  );
}

/** Abaixo de LOW_DPI_THRESHOLD efetivos a cliente recebe aviso (não bloqueia). */
export function isLowDpi(pixelSize: Size, drawRect: Rect): boolean {
  return effectiveDpi(pixelSize, drawRect) < LOW_DPI_THRESHOLD;
}

/**
 * Tamanho em pixels para cobrir `drawRect` exatamente em `dpi`. Quem chama faz o mínimo com o
 * tamanho de origem (nunca amplia) — ver `resampledPixelSize`.
 */
export function targetPixelSize(
  drawRect: Rect,
  dpi: number = OUTPUT_DPI,
): Size {
  return {
    width: Math.ceil((drawRect.width / MM_PER_INCH) * dpi),
    height: Math.ceil((drawRect.height / MM_PER_INCH) * dpi),
  };
}

/**
 * Tamanho final para o worker reamostrar antes de embutir no PDF: reduz para `dpi` efetivos
 * mantendo a proporção; se a imagem já está em `dpi` ou abaixo, devolve o tamanho de origem.
 */
export function resampledPixelSize(
  pixelSize: Size,
  drawRect: Rect,
  dpi: number = OUTPUT_DPI,
): Size {
  const current = effectiveDpi(pixelSize, drawRect);
  if (current <= dpi)
    return { width: pixelSize.width, height: pixelSize.height };
  const target = targetPixelSize(drawRect, dpi);
  return {
    width: Math.min(pixelSize.width, target.width),
    height: Math.min(pixelSize.height, target.height),
  };
}

/** Distância (mm) do deslocamento máximo permitido em cada eixo — útil para o editor. */
export function maxBackgroundOffset(
  pixelSize: Size,
  box: Rect,
  zoom: number,
): { x: Mm; y: Mm } {
  const s = coverScale(pixelSize, box) * Math.max(1, zoom);
  return {
    x: (pixelSize.width * s - box.width) / 2,
    y: (pixelSize.height * s - box.height) / 2,
  };
}
