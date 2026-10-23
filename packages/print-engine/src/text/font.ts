// Fonte carregada para layout. Usa fontkit (mesma lib que o PDFKit usa por dentro), que roda no
// navegador e no Node, faz shaping OpenType (kerning GPOS/kern, ligaturas, calt) e expõe o contorno
// de cada glifo. O editor e o PDF desenham os mesmos contornos — paridade exata.

import { create, type Font, type Glyph } from "fontkit";

/** Comando de contorno em unidades da fonte (y para cima), já só com cúbicas. */
export type FontPathCommand =
  | { op: "M"; x: number; y: number }
  | { op: "L"; x: number; y: number }
  | {
      op: "C";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      x: number;
      y: number;
    }
  | { op: "Z" };

export interface ShapedGlyph {
  id: number;
  /** Posição do glifo (caneta + deslocamento), em unidades da fonte. */
  x: number;
  y: number;
  commands: FontPathCommand[];
}

export interface ShapedRun {
  /** Soma dos avanços, em unidades da fonte. */
  advance: number;
  glyphs: ShapedGlyph[];
  /** Extensão horizontal da tinta (caixa de controle), relativa ao início da caneta; null se vazio. */
  ink: { minX: number; maxX: number } | null;
}

export interface PrintFont {
  readonly familyName: string;
  readonly unitsPerEm: number;
  /** Ascendente (hhea), unidades da fonte, positivo. */
  readonly ascent: number;
  /** Descendente (hhea) em módulo, unidades da fonte, positivo. */
  readonly descent: number;
  /** A fonte tem glifo para este caractere (um code point)? */
  hasChar(char: string): boolean;
  /** Shaping de uma linha com as features padrão do fontkit (kern, liga, calt...). */
  shape(text: string): ShapedRun;
}

function convertGlyphPath(glyph: Glyph): FontPathCommand[] {
  const out: FontPathCommand[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  for (const { command, args } of glyph.path.commands) {
    const a = (i: number) => args[i] ?? 0;
    switch (command) {
      case "moveTo":
        cx = sx = a(0);
        cy = sy = a(1);
        out.push({ op: "M", x: cx, y: cy });
        break;
      case "lineTo":
        cx = a(0);
        cy = a(1);
        out.push({ op: "L", x: cx, y: cy });
        break;
      case "quadraticCurveTo": {
        const qx = a(0);
        const qy = a(1);
        const x = a(2);
        const y = a(3);
        out.push({
          op: "C",
          x1: cx + (2 / 3) * (qx - cx),
          y1: cy + (2 / 3) * (qy - cy),
          x2: x + (2 / 3) * (qx - x),
          y2: y + (2 / 3) * (qy - y),
          x,
          y,
        });
        cx = x;
        cy = y;
        break;
      }
      case "bezierCurveTo":
        out.push({
          op: "C",
          x1: a(0),
          y1: a(1),
          x2: a(2),
          y2: a(3),
          x: a(4),
          y: a(5),
        });
        cx = a(4);
        cy = a(5);
        break;
      case "closePath":
        out.push({ op: "Z" });
        cx = sx;
        cy = sy;
        break;
    }
  }
  return out;
}

function toBytes(bytes: ArrayBuffer | Uint8Array): Uint8Array {
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

function wrapFont(font: Font): PrintFont {
  const pathCache = new Map<number, FontPathCommand[]>();
  const commandsFor = (glyph: Glyph): FontPathCommand[] => {
    let cached = pathCache.get(glyph.id);
    if (!cached) {
      cached = convertGlyphPath(glyph);
      pathCache.set(glyph.id, cached);
    }
    return cached;
  };
  const ascent = font.ascent || font["OS/2"]?.typoAscender || font.bbox.maxY;
  const descent = Math.abs(
    font.descent || font["OS/2"]?.typoDescender || font.bbox.minY,
  );

  return {
    familyName: font.familyName ?? "",
    unitsPerEm: font.unitsPerEm,
    ascent,
    descent,
    hasChar(char: string): boolean {
      const cp = char.codePointAt(0);
      return cp !== undefined && font.hasGlyphForCodePoint(cp);
    },
    shape(text: string): ShapedRun {
      const run = font.layout(text);
      const glyphs: ShapedGlyph[] = [];
      let pen = 0;
      let minX = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      run.glyphs.forEach((glyph, i) => {
        const pos = run.positions[i];
        const x = pen + (pos?.xOffset ?? 0);
        const y = pos?.yOffset ?? 0;
        const commands = commandsFor(glyph);
        for (const c of commands) {
          if (c.op === "Z") continue;
          const xs = c.op === "C" ? [c.x1, c.x2, c.x] : [c.x];
          for (const v of xs) {
            minX = Math.min(minX, x + v);
            maxX = Math.max(maxX, x + v);
          }
        }
        glyphs.push({ id: glyph.id, x, y, commands });
        pen += pos?.xAdvance ?? glyph.advanceWidth;
      });
      return {
        advance: pen,
        glyphs,
        ink: minX <= maxX ? { minX, maxX } : null,
      };
    },
  };
}

/**
 * Carrega uma fonte (TTF/OTF/WOFF/WOFF2) a partir dos bytes. Funciona no navegador e no Node.
 * Coleções (.ttc) não são aceitas.
 */
export function loadFont(bytes: ArrayBuffer | Uint8Array): PrintFont {
  // O tipo do fontkit pede Buffer, mas a implementação aceita qualquer Uint8Array (inclusive no navegador).
  const parsed = create(toBytes(bytes) as Buffer);
  if ("fonts" in parsed) {
    throw new Error(
      "print-engine: coleções de fontes (.ttc/.dfont) não são suportadas",
    );
  }
  return wrapFont(parsed);
}

/** Caracteres que toda fonte da loja precisa ter (PT-BR). Ver docs/ESPECIFICACAO.md §6.7. */
export const REQUIRED_GLYPHS: string =
  "ãâáàäçéêèíîóôõöúûüÃÂÁÀÇÉÊÍÓÔÕÚ" +
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789" +
  ".,;:!?-'\"()&@/#%+";

/** Caracteres de `REQUIRED_GLYPHS` (ou de `chars`) que a fonte não tem. */
export function checkFontGlyphs(
  font: PrintFont,
  chars: string = REQUIRED_GLYPHS,
): string[] {
  return [...new Set(chars)].filter((c) => !font.hasChar(c));
}
