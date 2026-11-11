// Desenho de uma peça (em coordenadas da peça, mm) e de réguas.

import { type RulerTick, rulerTicks } from "../marks";
import type { Matrix } from "../rect";
import { textGradient } from "../text/gradient";
import { roundedRectPath } from "../text/path";
import type { Mm, Rect } from "../types";
import type { Canvas } from "./canvas";
import type { PreparedPiece } from "./prepare";

/**
 * Desenha a peça: fundo recortado na printBox; depois tarjas e textos recortados na área segura.
 * O chamador aplica a transformação da peça (posição/rotação na folha ou miniatura).
 */
export function drawPiece(canvas: Canvas, piece: PreparedPiece): void {
  const { printBox, safeBox } = piece.geometry;
  canvas.withState(() => {
    canvas.clipRect(printBox);
    const bg = piece.background;
    if (bg.kind === "solid") {
      canvas.fillRect(printBox, bg.colorHex);
    } else {
      const img = canvas.image(bg.imageKey);
      const r = bg.drawRect;
      canvas.doc.image(img, r.x, r.y, { width: r.width, height: r.height });
    }
  });
  if (piece.texts.length === 0) return;
  canvas.withState(() => {
    canvas.clipRect(safeBox);
    for (const { box, layout } of piece.texts) {
      const plate = box.plate;
      if (plate?.enabled && layout.plateRect) {
        canvas.fillPath(
          roundedRectPath(layout.plateRect, plate.radius),
          plate.colorHex,
          Math.min(1, Math.max(0, plate.opacity)),
        );
      }
      const gradient = textGradient(box, layout.textRect);
      if (gradient) canvas.fillPathGradient(layout.commands, gradient);
      else canvas.fillPath(layout.commands, box.colorHex);
    }
  });
}

export interface RulerOptions {
  length: Mm;
  /** Tamanho dos números. */
  fontSize: Mm;
  /** Texto depois do último número (ex.: "mm"). */
  unit?: string;
}

/**
 * Régua com origem em (0, 0) do sistema atual: linha em y = 0, traços para baixo, números abaixo.
 * Use `transform` para posicionar/girar.
 */
export function drawRuler(canvas: Canvas, options: RulerOptions): void {
  const ticks: RulerTick[] = rulerTicks(options.length);
  const lineWidth = 0.12;
  canvas.strokeSegments(
    [
      { x1: 0, y1: 0, x2: options.length, y2: 0 },
      ...ticks.map((t) => ({ x1: t.at, y1: 0, x2: t.at, y2: t.length })),
    ],
    "#000000",
    lineWidth,
  );
  const style = { size: options.fontSize, color: "#000000" };
  const baseline = 3 + options.fontSize * 1.15;
  for (const t of ticks) {
    if (!t.label) continue;
    const w = canvas.textWidth(t.label, style);
    canvas.text(t.label, t.at - w / 2, baseline, style);
  }
  if (options.unit) {
    const last = canvas.textWidth(String(options.length), style);
    canvas.text(
      options.unit,
      options.length + last / 2 + options.fontSize * 0.4,
      baseline,
      style,
    );
  }
}

/** Matriz que leva a régua (horizontal, origem no canto superior esquerdo do bloco) para `rect`. */
export function rulerMatrix(rect: Rect, vertical: boolean, inset: Mm): Matrix {
  if (!vertical) {
    return { a: 1, b: 0, c: 0, d: 1, e: rect.x + inset, f: rect.y + 0.5 };
  }
  // Girada −90°: lida de baixo para cima, traços para a direita.
  return {
    a: 0,
    b: -1,
    c: 1,
    d: 0,
    e: rect.x + 0.5,
    f: rect.y + rect.height - inset,
  };
}
