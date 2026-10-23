// Utilitários de retângulos e matrizes afins em mm (y cresce para baixo).

import type { Mm, Rect } from "./types";

/** Tolerância numérica para comparações em mm (1 µm). */
export const EPSILON_MM: Mm = 1e-3;

export function rectRight(r: Rect): Mm {
  return r.x + r.width;
}

export function rectBottom(r: Rect): Mm {
  return r.y + r.height;
}

/** Expande o retângulo `d` mm em todos os lados (negativo encolhe). */
export function expandRect(r: Rect, d: Mm): Rect {
  return {
    x: r.x - d,
    y: r.y - d,
    width: r.width + 2 * d,
    height: r.height + 2 * d,
  };
}

export interface Insets {
  left: Mm;
  top: Mm;
  right: Mm;
  bottom: Mm;
}

/** Recua o retângulo por lado. */
export function insetRect(r: Rect, i: Insets): Rect {
  return {
    x: r.x + i.left,
    y: r.y + i.top,
    width: r.width - i.left - i.right,
    height: r.height - i.top - i.bottom,
  };
}

/** Verdadeiro quando os retângulos se sobrepõem com área positiva (encostar não conta). */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < rectRight(b) - EPSILON_MM &&
    b.x < rectRight(a) - EPSILON_MM &&
    a.y < rectBottom(b) - EPSILON_MM &&
    b.y < rectBottom(a) - EPSILON_MM
  );
}

/** Verdadeiro quando `inner` está inteiro dentro de `outer` (com tolerância). */
export function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x - EPSILON_MM &&
    inner.y >= outer.y - EPSILON_MM &&
    rectRight(inner) <= rectRight(outer) + EPSILON_MM &&
    rectBottom(inner) <= rectBottom(outer) + EPSILON_MM
  );
}

/** Matriz afim: x' = a·x + c·y + e ; y' = b·x + d·y + f (mesma convenção do PDF). */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export function applyMatrix(
  m: Matrix,
  x: number,
  y: number,
): { x: number; y: number } {
  return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
}

/** Composição: primeiro aplica `inner`, depois `outer`. */
export function multiplyMatrix(outer: Matrix, inner: Matrix): Matrix {
  return {
    a: outer.a * inner.a + outer.c * inner.b,
    b: outer.b * inner.a + outer.d * inner.b,
    c: outer.a * inner.c + outer.c * inner.d,
    d: outer.b * inner.c + outer.d * inner.d,
    e: outer.a * inner.e + outer.c * inner.f + outer.e,
    f: outer.b * inner.e + outer.d * inner.f + outer.f,
  };
}

/** Caixa envolvente do retângulo transformado. */
export function transformRect(m: Matrix, r: Rect): Rect {
  const corners = [
    applyMatrix(m, r.x, r.y),
    applyMatrix(m, rectRight(r), r.y),
    applyMatrix(m, r.x, rectBottom(r)),
    applyMatrix(m, rectRight(r), rectBottom(r)),
  ];
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
