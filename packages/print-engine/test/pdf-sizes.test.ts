// Conferência do PDF de impressão de verdade, para todos os tamanhos × tipos de capa × lado do arame.
// Lê o que foi desenhado em cada página (recorte da arte, imagem e marcas de corte) e mede em mm:
// - peça = corte + 2 × excesso (dobra de 15 mm em "capa dura com dobra"; sangria de 3 mm nas demais);
// - marcas de corte exatamente na linha de corte, a `excesso` mm da borda da arte (a dobra fica fora do corte);
// - a arte cobre a peça inteira (a dobra também é impressa);
// - tudo dentro da área imprimível da folha, sem peças sobrepostas.

import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  type PDFRawStream,
  type PDFRef,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import { type OrderItemInput, prepareOrder, renderItemPdf } from "../src/pdf";
import { SHEET_SIZES, SIZE_PRESETS } from "../src/presets";
import type { BindingSide, CoverType, Rect } from "../src/types";
import { mmToPt } from "../src/units";
import { fontBytes, spec } from "./helpers";
import { testPattern } from "./png";

const PT = mmToPt(1);
const TOL = 0.05; // mm

type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];

interface Drawn {
  /** Arte desenhada: recorte ativo e retângulo da imagem, em mm (origem no canto superior esquerdo). */
  images: { clip: Rect; image: Rect }[];
  /** Segmentos de traço (marcas de corte e régua), em mm. */
  lines: { x1: number; y1: number; x2: number; y2: number }[];
}

/** Tokens de um content stream (números, nomes, operadores; strings e arrays de texto ignorados). */
function tokens(src: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (/\s/.test(c)) i++;
    else if (c === "(") {
      let depth = 0;
      for (; i < src.length; i++) {
        if (src[i] === "\\") i++;
        else if (src[i] === "(") depth++;
        else if (src[i] === ")" && --depth === 0) break;
      }
      i++;
      out.push("<str>");
    } else if (c === "<" && src[i + 1] !== "<") {
      i = src.indexOf(">", i) + 1;
      out.push("<str>");
    } else if (c === "[" || c === "]") {
      out.push(c);
      i++;
    } else {
      let j = i;
      while (j < src.length && !/[\s()<>[\]]/.test(src[j] as string)) j++;
      if (j === i) j++;
      out.push(src.slice(i, j));
      i = j;
    }
  }
  return out;
}

function interpret(src: string, pageHeightPt: number): Drawn {
  const drawn: Drawn = { images: [], lines: [] };
  const toMm = (m: M, x: number, y: number) => ({
    x: (m[0] * x + m[2] * y + m[4]) / PT,
    y: (pageHeightPt - (m[1] * x + m[3] * y + m[5])) / PT,
  });
  const box = (pts: { x: number; y: number }[]): Rect => {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  };
  let state = { ctm: [1, 0, 0, 1, 0, 0] as M, clip: null as Rect | null };
  const stack: (typeof state)[] = [];
  let path: Rect[] = [];
  let sub: { x: number; y: number }[] = [];
  let pathLines: Drawn["lines"] = [];
  let clipNext = false;
  let nums: number[] = [];
  let inArray = 0;
  for (const t of tokens(src)) {
    if (t === "[") inArray++;
    else if (t === "]") inArray--;
    if (inArray || t === "]" || t === "<str>") continue;
    const n = Number(t);
    if (!Number.isNaN(n) && t !== "") {
      nums.push(n);
      continue;
    }
    switch (t) {
      case "q":
        stack.push({ ...state });
        break;
      case "Q":
        state = stack.pop() ?? state;
        break;
      case "cm":
        state.ctm = mul(nums.slice(-6) as M, state.ctm);
        break;
      case "re": {
        const [x, y, w, h] = nums.slice(-4) as [number, number, number, number];
        path.push(box([toMm(state.ctm, x, y), toMm(state.ctm, x + w, y + h)]));
        break;
      }
      case "m":
        sub = [toMm(state.ctm, nums.at(-2) ?? 0, nums.at(-1) ?? 0)];
        break;
      case "l": {
        const p = toMm(state.ctm, nums.at(-2) ?? 0, nums.at(-1) ?? 0);
        const prev = sub.at(-1);
        if (prev) pathLines.push({ x1: prev.x, y1: prev.y, x2: p.x, y2: p.y });
        sub.push(p);
        break;
      }
      case "W":
      case "W*":
        clipNext = true;
        break;
      case "S":
        drawn.lines.push(...pathLines);
        path = [];
        pathLines = [];
        break;
      case "n":
      case "f":
      case "f*":
      case "B":
      case "b":
        if (clipNext && path[0]) state.clip = path[0];
        clipNext = false;
        path = [];
        pathLines = [];
        break;
      case "Do":
        if (state.clip)
          drawn.images.push({
            clip: state.clip,
            image: box([toMm(state.ctm, 0, 0), toMm(state.ctm, 1, 1)]),
          });
        break;
    }
    nums = [];
  }
  return drawn;
}

async function readPages(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => {
    const { width, height } = page.getSize();
    const contents = page.node.Contents();
    const streams =
      contents instanceof PDFArray
        ? contents
            .asArray()
            .map((r) => pdf.context.lookup(r as PDFRef) as PDFRawStream)
        : [contents as unknown as PDFRawStream];
    const src = streams
      .map((s) =>
        new TextDecoder("latin1").decode(decodePDFRawStream(s).decode()),
      )
      .join("\n");
    return {
      widthMm: width / PT,
      heightMm: height / PT,
      drawn: interpret(src, height),
    };
  });
}

const near = (a: number, b: number) => Math.abs(a - b) <= TOL;

function item(
  trimWidth: number,
  trimHeight: number,
  coverType: CoverType,
  bindingSide: BindingSide,
): OrderItemInput {
  return {
    productName: "Agenda",
    sizeLabel: `${trimWidth}×${trimHeight}`,
    spec: spec(trimWidth, trimHeight, coverType, { bindingSide }),
    quantity: 1,
    options: [],
    design: {
      background: {
        kind: "art",
        artId: "art",
        pixelSize: { width: 300, height: 400 },
      },
      backCover: { kind: "same_as_front" },
      textBoxes: [],
    },
  };
}

const COVERS: CoverType[] = ["flexible", "hard_flush", "hard_wrap"];
const SIDES: BindingSide[] = ["left", "top"];
const CASES = SIZE_PRESETS.flatMap((p) =>
  COVERS.flatMap((c) =>
    SIDES.map((s) => [p.label, p.trimWidth, p.trimHeight, c, s] as const),
  ),
);

describe("PDF de impressão: medidas reais de cada tamanho", () => {
  it.each(CASES)(
    "%s (%i × %i mm) · %s · arame %s",
    async (_label, tw, th, coverType, bindingSide) => {
      const input = {
        order: {
          number: 1,
          createdAt: "2026-11-11T12:00:00Z",
          customerName: "Ana",
          customerWhatsapp: "(11) 98765-4321",
          totalCents: 1000,
        },
        items: [item(tw, th, coverType, bindingSide)],
        assets: {
          images: { art: testPattern(300, 400) },
          fonts: { noto: fontBytes() },
        },
      };
      const [prepared] = prepareOrder(input);
      const sheet = prepared?.spec.sheet ?? "A4";
      const excess = coverType === "hard_wrap" ? 15 : 3;
      const pieceW = tw + 2 * excess;
      const pieceH = th + 2 * excess;

      const pages = await readPages(await renderItemPdf(input, 0));
      const pieces = pages.flatMap((page, pageIndex) => {
        // Folha no tamanho certo (A3 só quando a peça não cabe em A4).
        expect(page.widthMm).toBeCloseTo(SHEET_SIZES[sheet].width, 1);
        expect(page.heightMm).toBeCloseTo(SHEET_SIZES[sheet].height, 1);
        return page.drawn.images.map((d) => ({ ...d, page, pageIndex }));
      });
      // Frente + contracapa.
      expect(pieces).toHaveLength(2);

      for (const { clip, image, page } of pieces) {
        const rotated = !near(clip.width, pieceW);
        const w = rotated ? pieceH : pieceW;
        const h = rotated ? pieceW : pieceH;
        // Peça = corte + excesso dos dois lados (com a dobra em capa dura com dobra).
        expect(clip.width).toBeCloseTo(w, 1);
        expect(clip.height).toBeCloseTo(h, 1);
        // A arte cobre a peça inteira, inclusive a dobra/sangria.
        expect(image.x).toBeLessThanOrEqual(clip.x + TOL);
        expect(image.y).toBeLessThanOrEqual(clip.y + TOL);
        expect(image.x + image.width).toBeGreaterThanOrEqual(
          clip.x + clip.width - TOL,
        );
        expect(image.y + image.height).toBeGreaterThanOrEqual(
          clip.y + clip.height - TOL,
        );
        // Dentro da área imprimível (margem da impressora de 3 mm).
        expect(clip.x).toBeGreaterThanOrEqual(3 - TOL);
        expect(clip.y).toBeGreaterThanOrEqual(3 - TOL);
        expect(clip.x + clip.width).toBeLessThanOrEqual(page.widthMm - 3 + TOL);
        expect(clip.y + clip.height).toBeLessThanOrEqual(
          page.heightMm - 3 + TOL,
        );

        // Linha de corte = peça recuada `excesso` mm de cada lado: medida pelas marcas de corte.
        const cut = {
          left: clip.x + excess,
          right: clip.x + clip.width - excess,
          top: clip.y + excess,
          bottom: clip.y + clip.height - excess,
        };
        expect(cut.right - cut.left).toBeCloseTo(rotated ? th : tw, 1);
        expect(cut.bottom - cut.top).toBeCloseTo(rotated ? tw : th, 1);
        const lines = page.drawn.lines;
        const horizontalAt = (y: number, outsideLeft: boolean) =>
          lines.some(
            (l) =>
              near(l.y1, y) &&
              near(l.y2, y) &&
              (outsideLeft
                ? Math.max(l.x1, l.x2) < clip.x
                : Math.min(l.x1, l.x2) > clip.x + clip.width),
          );
        const verticalAt = (x: number, above: boolean) =>
          lines.some(
            (l) =>
              near(l.x1, x) &&
              near(l.x2, x) &&
              (above
                ? Math.max(l.y1, l.y2) < clip.y
                : Math.min(l.y1, l.y2) > clip.y + clip.height),
          );
        for (const y of [cut.top, cut.bottom]) {
          expect(horizontalAt(y, true), `marca à esquerda em y=${y}`).toBe(
            true,
          );
          expect(horizontalAt(y, false), `marca à direita em y=${y}`).toBe(
            true,
          );
        }
        for (const x of [cut.left, cut.right]) {
          expect(verticalAt(x, true), `marca em cima em x=${x}`).toBe(true);
          expect(verticalAt(x, false), `marca embaixo em x=${x}`).toBe(true);
        }
      }

      // Peças da mesma folha não se sobrepõem.
      const [a, b] = pieces;
      if (a && b && a.pageIndex === b.pageIndex) {
        const overlap =
          a.clip.x < b.clip.x + b.clip.width - TOL &&
          b.clip.x < a.clip.x + a.clip.width - TOL &&
          a.clip.y < b.clip.y + b.clip.height - TOL &&
          b.clip.y < a.clip.y + a.clip.height - TOL;
        expect(overlap).toBe(false);
      }
    },
  );
});
