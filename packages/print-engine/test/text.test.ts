import { describe, expect, it } from "vitest";
import { pieceGeometry } from "../src/geometry";
import { rectContains } from "../src/rect";
import {
  checkFontGlyphs,
  loadFont,
  type PrintFont,
  REQUIRED_GLYPHS,
} from "../src/text/font";
import { clampTextBox, layoutTextBox, textBoxHeight } from "../src/text/layout";
import { controlBounds, roundedRectPath, toSvgPath } from "../src/text/path";
import { MIN_FONT_SIZE_MM, type TextBox } from "../src/types";
import { A5, fontBytes, notoSans } from "./helpers";

const geometry = pieceGeometry(A5, "front");
const safe = geometry.safeBox; // { x: 18, y: 8, width: 135, height: 205 }

function textBox(overrides: Partial<TextBox> = {}): TextBox {
  return {
    id: "t1",
    text: "Ana Clara",
    fontId: "noto",
    colorHex: "#222222",
    fontSize: 10,
    x: 30,
    y: 40,
    width: 100,
    align: "left",
    ...overrides,
  };
}

describe("loadFont", () => {
  it("lê métricas da Noto Sans", () => {
    const f = notoSans();
    expect(f.familyName).toBe("Noto Sans");
    expect(f.unitsPerEm).toBe(1000);
    expect(f.ascent).toBe(1069);
    expect(f.descent).toBe(293);
  });

  it("aceita ArrayBuffer", () => {
    const ab = new Uint8Array(fontBytes()).buffer;
    expect(loadFont(ab).unitsPerEm).toBe(1000);
  });

  it("aplica kerning (AV mais estreito que A + V)", () => {
    const f = notoSans();
    const av = f.shape("AV").advance;
    expect(av).toBeLessThan(f.shape("A").advance + f.shape("V").advance);
  });

  it("bytes inválidos lançam erro", () => {
    expect(() => loadFont(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});

describe("checkFontGlyphs", () => {
  it("Noto Sans tem todos os caracteres de PT-BR", () => {
    expect(checkFontGlyphs(notoSans())).toEqual([]);
  });

  it("lista os que faltam", () => {
    const base = notoSans();
    const partial: PrintFont = { ...base, hasChar: (c) => !"ãÇ".includes(c) };
    expect(checkFontGlyphs(partial)).toEqual(["ã", "Ç"]);
    expect(REQUIRED_GLYPHS).toContain("õ");
  });
});

describe("layoutTextBox", () => {
  const font = notoSans();
  const lineFactor = (1069 + 293) / 1000;

  it("cabe sem reduzir: tamanho, altura e baseline", () => {
    const r = layoutTextBox(textBox(), font, safe);
    expect(r.fontSize).toBe(10);
    expect(r.shrunk).toBe(false);
    expect(r.overflow).toBe(false);
    expect(r.lineHeight).toBeCloseTo(lineFactor * 10);
    expect(r.ascent).toBeCloseTo(10.69);
    expect(r.descent).toBeCloseTo(2.93);
    expect(r.box).toEqual({
      x: 30,
      y: 40,
      width: 100,
      height: lineFactor * 10,
    });
    expect(r.y).toBeCloseTo(40 + 10.69);
    expect(r.textWidth).toBeCloseTo(
      (font.shape("Ana Clara").advance / 1000) * 10,
    );
    expect(r.path.startsWith("M")).toBe(true);
    expect(r.plateRect).toBeUndefined();
  });

  it("contorno fica dentro da caixa", () => {
    for (const align of ["left", "center", "right"] as const) {
      const r = layoutTextBox(
        textBox({ align, text: "Ágata Ção ÕÉ" }),
        font,
        safe,
      );
      const b = controlBounds(r.commands);
      if (!b) throw new Error("sem contorno");
      expect(b.x).toBeGreaterThanOrEqual(r.box.x - 1e-6);
      expect(b.x + b.width).toBeLessThanOrEqual(r.box.x + r.box.width + 1e-6);
    }
  });

  it("alinhamento esquerda/centro/direita", () => {
    const left = layoutTextBox(textBox({ align: "left" }), font, safe);
    const center = layoutTextBox(textBox({ align: "center" }), font, safe);
    const right = layoutTextBox(textBox({ align: "right" }), font, safe);
    const w = left.textWidth;
    expect(center.x - left.x).toBeCloseTo((100 - w) / 2, 1);
    expect(right.x - left.x).toBeCloseTo(100 - w, 1);
    expect(center.y).toBeCloseTo(left.y);
  });

  it("auto-shrink: texto longo reduz até caber exatamente", () => {
    const text = "Ana Clara Albuquerque de Souza";
    const r = layoutTextBox(textBox({ text, width: 60 }), font, safe);
    expect(r.shrunk).toBe(true);
    expect(r.overflow).toBe(false);
    expect(r.fontSize).toBeLessThan(10);
    expect(r.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE_MM);
    const b = controlBounds(r.commands);
    if (!b) throw new Error("sem contorno");
    expect(b.x + b.width).toBeLessThanOrEqual(30 + 60 + 1e-6);
    // altura da caixa continua a do tamanho pedido; linha centralizada nela
    expect(r.box.height).toBeCloseTo(lineFactor * 10);
    const lineTop = r.y - r.ascent;
    expect(lineTop - 40).toBeCloseTo((r.box.height - r.lineHeight) / 2);
  });

  it("overflow abaixo do tamanho mínimo", () => {
    const text =
      "Um texto muito muito muito muito muito longo para esta caixa estreita";
    const r = layoutTextBox(textBox({ text, width: 30 }), font, safe);
    expect(r.fontSize).toBe(MIN_FONT_SIZE_MM);
    expect(r.overflow).toBe(true);
  });

  it("tarja: altura inclui padding e tarja envolve a linha", () => {
    const plate = {
      enabled: true,
      colorHex: "#ffffff",
      opacity: 0.8,
      radius: 2,
      padding: 2,
    };
    const box = textBox({ plate, align: "center" });
    expect(textBoxHeight(box, font)).toBeCloseTo(lineFactor * 10 + 4);
    const r = layoutTextBox(box, font, safe);
    expect(r.box.height).toBeCloseTo(lineFactor * 10 + 4);
    const p = r.plateRect;
    if (!p) throw new Error("sem tarja");
    expect(rectContains(r.box, p)).toBe(true);
    expect(p.height).toBeCloseTo(r.lineHeight + 4);
    const b = controlBounds(r.commands);
    if (!b) throw new Error("sem contorno");
    expect(b.x).toBeGreaterThanOrEqual(p.x + 2 - 1e-6);
    expect(b.x + b.width).toBeLessThanOrEqual(p.x + p.width - 2 + 1e-6);
  });

  it("tarja desligada ou texto vazio: sem tarja", () => {
    const plate = {
      enabled: false,
      colorHex: "#fff",
      opacity: 1,
      radius: 0,
      padding: 3,
    };
    expect(
      layoutTextBox(textBox({ plate }), font, safe).plateRect,
    ).toBeUndefined();
    const empty = layoutTextBox(
      textBox({ text: "", plate: { ...plate, enabled: true } }),
      font,
      safe,
    );
    expect(empty.plateRect).toBeUndefined();
    expect(empty.path).toBe("");
  });

  it("caixa fora da área segura é trazida para dentro", () => {
    const r = layoutTextBox(textBox({ x: 0, y: 300, width: 500 }), font, safe);
    expect(rectContains(safe, r.box)).toBe(true);
    expect(r.box.width).toBe(135);
    expect(r.box.x).toBe(18);
  });

  it("determinístico: mesma entrada, mesmo path (paridade editor/PDF)", () => {
    const a = layoutTextBox(textBox({ text: "Agenda 2027" }), font, safe);
    const b = layoutTextBox(
      textBox({ text: "Agenda 2027" }),
      loadFont(fontBytes()),
      safe,
    );
    expect(a.path).toBe(b.path);
    expect(a.path).toBe(toSvgPath(a.commands));
  });
});

describe("clampTextBox", () => {
  it("mantém a caixa dentro da área segura (frente: arame à esquerda)", () => {
    const font = notoSans();
    const box = textBox({ x: 0, y: 0, width: 50 });
    const c = clampTextBox(box, textBoxHeight(box, font), geometry);
    expect(c.x).toBe(18);
    expect(c.y).toBe(8);
    const far = clampTextBox(
      textBox({ x: 200, y: 400, width: 50 }),
      13.62,
      geometry,
    );
    expect(far.x).toBe(18 + 135 - 50);
    expect(far.y).toBeCloseTo(8 + 205 - 13.62);
    const wide = clampTextBox(textBox({ width: 400 }), 10, geometry);
    expect(wide.width).toBe(135);
  });

  it("contracapa: limite espelhado", () => {
    const back = pieceGeometry(A5, "back");
    const c = clampTextBox(textBox({ x: 200, width: 50 }), 10, back);
    expect(c.x + c.width).toBe(143);
  });
});

describe("path", () => {
  it("roundedRectPath começa e fecha", () => {
    const p = roundedRectPath({ x: 0, y: 0, width: 10, height: 5 }, 1);
    expect(toSvgPath(p)).toMatch(/^M1 0L9 0C.*Z$/);
    expect(controlBounds(p)).toEqual({ x: 0, y: 0, width: 10, height: 5 });
  });

  it("raio é limitado à metade do menor lado", () => {
    const p = roundedRectPath({ x: 0, y: 0, width: 10, height: 4 }, 9);
    expect(toSvgPath(p).startsWith("M2 0")).toBe(true);
  });
});
