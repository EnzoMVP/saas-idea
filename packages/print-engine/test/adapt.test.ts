import { describe, expect, it } from "vitest";
import {
  adaptTextBoxes,
  DEFAULT_SPEC,
  type PrintSpec,
  type TextBox,
} from "../src";

const A5: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "flexible",
};

const box: TextBox = {
  id: "nome",
  text: "Seu nome",
  fontId: "platform:poppins",
  colorHex: "#000",
  fontSize: 10,
  x: 20,
  y: 100,
  width: 100,
  align: "center",
  locked: true,
  plate: { enabled: true, colorHex: "#fff", opacity: 1, radius: 2, padding: 1 },
};

describe("adaptTextBoxes", () => {
  it("mesmo tamanho: cópia igual (inclusive a trava de texto fixo)", () => {
    const [b] = adaptTextBoxes([box], A5, A5);
    expect(b).toEqual(box);
    expect(b).not.toBe(box);
  });

  it("escala x/largura pela largura da peça, y pela altura e a fonte pela menor escala", () => {
    // printBox A5 flexível = 161 × 221 (sangria 3 mm); o dobro = 322 × 442.
    const double: PrintSpec = { ...A5, trimWidth: 316, trimHeight: 436 };
    const [b] = adaptTextBoxes([box], A5, double);
    expect(b).toMatchObject({
      x: 40,
      y: 200,
      width: 200,
      fontSize: 20,
      locked: true,
    });
    expect(b?.plate).toMatchObject({ radius: 4, padding: 2 });
  });

  it("arredonda em centésimos de mm (a loja e o servidor chegam no mesmo número)", () => {
    const a4: PrintSpec = { ...A5, trimWidth: 210, trimHeight: 297 };
    const [b] = adaptTextBoxes([box], A5, a4);
    for (const v of [b?.x, b?.y, b?.width, b?.fontSize])
      expect(Number.isInteger(Math.round((v ?? 0) * 100))).toBe(true);
    expect(b?.x).toBeCloseTo((20 * 216) / 161, 2);
    expect(b?.y).toBeCloseTo((100 * 303) / 221, 2);
    expect(b?.fontSize).toBeCloseTo(10 * Math.min(216 / 161, 303 / 221), 2);
  });
});
