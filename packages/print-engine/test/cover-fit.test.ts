import { describe, expect, it } from "vitest";
import {
  clampBackgroundAdjust,
  coverFitRect,
  effectiveDpi,
  isLowDpi,
  resampledPixelSize,
  targetPixelSize,
} from "../src/cover-fit";
import { rectContains } from "../src/rect";

const box = { x: 0, y: 0, width: 161, height: 221 };
const square = { width: 1000, height: 1000 };

describe("coverFitRect", () => {
  it("imagem quadrada numa box retrato: cobre a altura e centraliza na largura", () => {
    const r = coverFitRect(square, box);
    expect(r.width).toBeCloseTo(221);
    expect(r.height).toBeCloseTo(221);
    expect(r.x).toBeCloseTo(-30);
    expect(r.y).toBeCloseTo(0);
  });

  it("imagem larga numa box retrato", () => {
    const r = coverFitRect({ width: 4000, height: 1000 }, box);
    expect(r.height).toBeCloseTo(221);
    expect(r.width).toBeCloseTo(884);
    expect(r.x).toBeCloseTo((161 - 884) / 2);
  });

  it("imagem alta numa box retrato", () => {
    const r = coverFitRect({ width: 1000, height: 3000 }, box);
    expect(r.width).toBeCloseTo(161);
    expect(r.height).toBeCloseTo(483);
    expect(r.y).toBeCloseTo((221 - 483) / 2);
  });

  it("mesma proporção: encaixa exatamente", () => {
    const r = coverFitRect({ width: 1610, height: 2210 }, box);
    expect(r).toEqual({ x: 0, y: 0, width: 161, height: 221 });
  });

  it("zoom 2 amplia em torno do centro", () => {
    const r = coverFitRect(square, box, { zoom: 2, offsetX: 0, offsetY: 0 });
    expect(r.width).toBeCloseTo(442);
    expect(r.x).toBeCloseTo(80.5 - 221);
    expect(r.y).toBeCloseTo(110.5 - 221);
  });

  it("zoom < 1 é tratado como 1 (nunca deixa área sem imagem)", () => {
    const r = coverFitRect(square, box, { zoom: 0.5, offsetX: 0, offsetY: 0 });
    expect(r.width).toBeCloseTo(221);
  });

  it("deslocamento é limitado para a imagem continuar cobrindo a box", () => {
    const right = coverFitRect(square, box, {
      zoom: 1,
      offsetX: 100,
      offsetY: 50,
    });
    expect(right.x).toBeCloseTo(0); // máximo +30
    expect(right.y).toBeCloseTo(0); // sem folga vertical
    const left = coverFitRect(square, box, {
      zoom: 1,
      offsetX: -100,
      offsetY: 0,
    });
    expect(left.x + left.width).toBeCloseTo(161);
    const within = coverFitRect(square, box, {
      zoom: 1,
      offsetX: 10,
      offsetY: 0,
    });
    expect(within.x).toBeCloseTo(-20);
  });

  it("box fora da origem", () => {
    const b = { x: 10, y: 20, width: 100, height: 50 };
    const r = coverFitRect(square, b, {
      zoom: 1.5,
      offsetX: -999,
      offsetY: 999,
    });
    expect(rectContains(r, b)).toBe(true);
    // centro deslocado para a esquerda/baixo até o limite: borda direita e borda de cima encostam
    expect(r.x + r.width).toBeCloseTo(110);
    expect(r.y).toBeCloseTo(20);
  });

  it("propriedade: com qualquer ajuste a imagem sempre cobre a box", () => {
    const sizes = [
      { width: 640, height: 480 },
      { width: 480, height: 640 },
      { width: 3000, height: 3000 },
      { width: 123, height: 4567 },
    ];
    for (const px of sizes) {
      for (const zoom of [1, 1.3, 2.7]) {
        for (const off of [-500, -12.3, 0, 7.7, 500]) {
          const r = coverFitRect(px, box, {
            zoom,
            offsetX: off,
            offsetY: -off,
          });
          expect(rectContains(r, box)).toBe(true);
          expect(r.width / r.height).toBeCloseTo(px.width / px.height);
        }
      }
    }
  });

  it("clampBackgroundAdjust normaliza o estado do editor", () => {
    expect(
      clampBackgroundAdjust(square, box, {
        zoom: 1,
        offsetX: 99,
        offsetY: -99,
      }),
    ).toEqual({
      zoom: 1,
      offsetX: 30,
      offsetY: 0,
    });
    expect(clampBackgroundAdjust(square, box)).toEqual({
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    });
  });
});

describe("DPI", () => {
  it("effectiveDpi é o menor entre os eixos", () => {
    expect(
      effectiveDpi(
        { width: 3000, height: 3000 },
        { x: 0, y: 0, width: 254, height: 127 },
      ),
    ).toBe(300);
    expect(
      effectiveDpi(
        { width: 1000, height: 1000 },
        { x: 0, y: 0, width: 25.4, height: 254 },
      ),
    ).toBe(100);
  });

  it("DPI efetivo do cover-fit de uma foto de celular num A5", () => {
    const px = { width: 4032, height: 3024 };
    const r = coverFitRect(px, box);
    // altura 221 mm cobre 3024 px → 347,6 DPI
    expect(effectiveDpi(px, r)).toBeCloseTo(3024 / (221 / 25.4), 5);
    expect(isLowDpi(px, r)).toBe(false);
    const zoom2 = coverFitRect(px, box, { zoom: 2, offsetX: 0, offsetY: 0 });
    expect(isLowDpi(px, zoom2)).toBe(false); // ~174 DPI: imprime bem
    const zoom3 = coverFitRect(px, box, { zoom: 3, offsetX: 0, offsetY: 0 });
    expect(isLowDpi(px, zoom3)).toBe(true); // ~116 DPI
  });

  it("targetPixelSize a 300 DPI", () => {
    expect(targetPixelSize({ x: 0, y: 0, width: 25.4, height: 50.8 })).toEqual({
      width: 300,
      height: 600,
    });
    expect(
      targetPixelSize({ x: 0, y: 0, width: 161, height: 221 }, 150),
    ).toEqual({
      width: 951,
      height: 1306,
    });
  });

  it("resampledPixelSize reduz para 300 DPI e nunca amplia", () => {
    const r = { x: 0, y: 0, width: 254, height: 254 };
    expect(resampledPixelSize({ width: 6000, height: 6000 }, r)).toEqual({
      width: 3000,
      height: 3000,
    });
    expect(resampledPixelSize({ width: 1000, height: 1000 }, r)).toEqual({
      width: 1000,
      height: 1000,
    });
  });
});
