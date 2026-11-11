// Degradê do texto no PDF de impressão: o gradiente gravado no arquivo é exatamente o de `textGradient`
// (mesma reta, em mm da peça, e mesmas cores) — o mesmo que o editor e a miniatura desenham.

import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  type PDFNumber,
  type PDFRef,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import { pieceGeometry } from "../src/geometry";
import { type OrderPdfInput, renderItemPdf } from "../src/pdf";
import { textGradient } from "../src/text/gradient";
import { layoutTextBox } from "../src/text/layout";
import type { GradientDirection, TextBox } from "../src/types";
import { mmToPt } from "../src/units";
import { A5, fontBytes, notoSans } from "./helpers";

const box = (overrides: Partial<TextBox> = {}): TextBox => ({
  id: "t",
  text: "Ana Clara",
  fontId: "noto",
  colorHex: "#e8a0b4",
  gradient: { toHex: "#8e44ad", direction: "horizontal" },
  fontSize: 12,
  x: 20,
  y: 150,
  width: 130,
  align: "center",
  ...overrides,
});

function input(textBoxes: TextBox[]): OrderPdfInput {
  return {
    order: {
      number: 1,
      createdAt: "2026-10-23T17:30:00Z",
      customerName: "Ana",
      customerWhatsapp: "(11) 98765-4321",
      totalCents: 100,
    },
    items: [
      {
        productName: "Agenda",
        sizeLabel: "A5",
        spec: A5,
        quantity: 1,
        options: [],
        design: {
          background: { kind: "solid", colorHex: "#ffffff" },
          backCover: { kind: "same_as_front" },
          textBoxes,
        },
      },
    ],
    assets: { images: {}, fonts: { noto: fontBytes() } },
  };
}

interface Shading {
  coords: number[];
  c0: number[];
  c1: number[];
  /** Escala da matriz do padrão (pt por mm). */
  scale: number;
}

const nums = (a: PDFArray) =>
  a.asArray().map((n) => (n as PDFNumber).asNumber());

async function shadings(bytes: Uint8Array): Promise<Shading[]> {
  const pdf = await PDFDocument.load(bytes);
  const out: Shading[] = [];
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || !obj.get(PDFName.of("PatternType")))
      continue;
    const sh = pdf.context.lookup(
      obj.get(PDFName.of("Shading")) as PDFRef,
      PDFDict,
    );
    let fn = pdf.context.lookup(sh.get(PDFName.of("Function")), PDFDict);
    const parts = fn.get(PDFName.of("Functions"));
    if (parts instanceof PDFArray)
      fn = pdf.context.lookup(parts.get(0), PDFDict);
    const m = nums(obj.get(PDFName.of("Matrix")) as PDFArray);
    out.push({
      coords: nums(sh.get(PDFName.of("Coords")) as PDFArray),
      c0: nums(fn.get(PDFName.of("C0")) as PDFArray),
      c1: nums(fn.get(PDFName.of("C1")) as PDFArray),
      scale: Math.hypot(m[0] ?? 0, m[1] ?? 0),
    });
  }
  return out;
}

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);

describe("degradê do texto no PDF", () => {
  const safe = pieceGeometry(A5, "front").safeBox;

  for (const direction of [
    "horizontal",
    "vertical",
    "diagonal",
  ] as GradientDirection[]) {
    it(`${direction}: mesma reta e mesmas cores de textGradient`, async () => {
      const b = box({ gradient: { toHex: "#8e44ad", direction } });
      const expected = textGradient(
        b,
        layoutTextBox(b, notoSans(), safe).textRect,
      );
      if (!expected) throw new Error("sem degradê");
      const found = await shadings(await renderItemPdf(input([b]), 0));
      // Uma por peça com texto: a frente (a contracapa "igual à capa" não leva textos).
      expect(found).toHaveLength(1);
      const s = found[0] as Shading;
      const want = [expected.x1, expected.y1, expected.x2, expected.y2];
      s.coords.forEach((v, i) => {
        expect(v).toBeCloseTo(want[i] ?? Number.NaN, 2);
      });
      s.c0.forEach((v, i) => {
        expect(v).toBeCloseTo(rgb("#e8a0b4")[i] ?? Number.NaN, 4);
      });
      s.c1.forEach((v, i) => {
        expect(v).toBeCloseTo(rgb("#8e44ad")[i] ?? Number.NaN, 4);
      });
      // Coordenadas em mm: a matriz do padrão converte para pt.
      expect(s.scale).toBeCloseTo(mmToPt(1), 5);
    });
  }

  it("texto de cor sólida não gera degradê", async () => {
    const found = await shadings(
      await renderItemPdf(input([box({ gradient: undefined })]), 0),
    );
    expect(found).toHaveLength(0);
  });

  it("um degradê por caixa, cada um com as suas cores", async () => {
    const found = await shadings(
      await renderItemPdf(
        input([
          box(),
          box({
            id: "u",
            y: 100,
            colorHex: "#2f5d8a",
            gradient: { toHex: "#5aa9c9", direction: "vertical" },
          }),
        ]),
        0,
      ),
    );
    expect(found).toHaveLength(2);
    const firsts = found.map((s) => s.c0.map((v) => Math.round(v * 255)));
    expect(firsts).toContainEqual([232, 160, 180]);
    expect(firsts).toContainEqual([47, 93, 138]);
  });
});
