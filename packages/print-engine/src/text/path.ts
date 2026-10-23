// Representação de caminhos vetoriais em mm (y para baixo), compartilhada entre editor e PDF.
// Curvas quadráticas das fontes TrueType são convertidas para cúbicas (o PDF só tem cúbicas),
// assim o SVG do editor e o PDF usam exatamente os mesmos pontos.

import type { Mm, Rect } from "../types";

export type PathCommand =
  | { op: "M"; x: Mm; y: Mm }
  | { op: "L"; x: Mm; y: Mm }
  | { op: "C"; x1: Mm; y1: Mm; x2: Mm; y2: Mm; x: Mm; y: Mm }
  | { op: "Z" };

/** Arredonda para µm: suficiente para impressão e mantém o SVG enxuto. */
function fmt(n: number): string {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
}

/** Converte comandos para o atributo `d` de um path SVG (mm). */
export function toSvgPath(commands: PathCommand[]): string {
  const parts: string[] = [];
  for (const c of commands) {
    switch (c.op) {
      case "M":
      case "L":
        parts.push(`${c.op}${fmt(c.x)} ${fmt(c.y)}`);
        break;
      case "C":
        parts.push(
          `C${fmt(c.x1)} ${fmt(c.y1)} ${fmt(c.x2)} ${fmt(c.y2)} ${fmt(c.x)} ${fmt(c.y)}`,
        );
        break;
      case "Z":
        parts.push("Z");
        break;
    }
  }
  return parts.join("");
}

/** Caixa de controle (inclui pontos de controle) dos comandos; null se vazio. */
export function controlBounds(commands: PathCommand[]): Rect | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const add = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const c of commands) {
    if (c.op === "Z") continue;
    if (c.op === "C") {
      add(c.x1, c.y1);
      add(c.x2, c.y2);
    }
    add(c.x, c.y);
  }
  if (minX > maxX) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Constante para aproximar um quarto de círculo com uma cúbica. */
const KAPPA = 0.5522847498;

/** Retângulo com cantos arredondados (raio limitado à metade do menor lado). */
export function roundedRectPath(r: Rect, radius: Mm): PathCommand[] {
  const rad = Math.max(0, Math.min(radius, r.width / 2, r.height / 2));
  const { x, y, width: w, height: h } = r;
  if (rad === 0) {
    return [
      { op: "M", x, y },
      { op: "L", x: x + w, y },
      { op: "L", x: x + w, y: y + h },
      { op: "L", x, y: y + h },
      { op: "Z" },
    ];
  }
  const k = rad * KAPPA;
  return [
    { op: "M", x: x + rad, y },
    { op: "L", x: x + w - rad, y },
    {
      op: "C",
      x1: x + w - rad + k,
      y1: y,
      x2: x + w,
      y2: y + rad - k,
      x: x + w,
      y: y + rad,
    },
    { op: "L", x: x + w, y: y + h - rad },
    {
      op: "C",
      x1: x + w,
      y1: y + h - rad + k,
      x2: x + w - rad + k,
      y2: y + h,
      x: x + w - rad,
      y: y + h,
    },
    { op: "L", x: x + rad, y: y + h },
    {
      op: "C",
      x1: x + rad - k,
      y1: y + h,
      x2: x,
      y2: y + h - rad + k,
      x,
      y: y + h - rad,
    },
    { op: "L", x, y: y + rad },
    { op: "C", x1: x, y1: y + rad - k, x2: x + rad - k, y2: y, x: x + rad, y },
    { op: "Z" },
  ];
}
