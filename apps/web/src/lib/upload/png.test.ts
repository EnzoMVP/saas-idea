import { describe, expect, it } from "vitest";
import { isPng, pngHasColorInfo } from "./png";

const chunk = (type: string, len = 4) => [
  0,
  0,
  0,
  len,
  ...[...type].map((c) => c.charCodeAt(0)),
  ...new Array(len).fill(0),
  0,
  0,
  0,
  0,
];
const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe("pngHasColorInfo", () => {
  it("detecta perfil/gama antes dos dados", () => {
    const withIcc = Uint8Array.from([
      ...sig,
      ...chunk("IHDR", 13),
      ...chunk("iCCP", 20),
      ...chunk("IDAT"),
    ]);
    expect(pngHasColorInfo(withIcc)).toBe(true);
    const withGama = Uint8Array.from([
      ...sig,
      ...chunk("IHDR", 13),
      ...chunk("gAMA"),
      ...chunk("IDAT"),
    ]);
    expect(pngHasColorInfo(withGama)).toBe(true);
  });

  it("PNG simples (só pHYs) pode ser otimizado", () => {
    const plain = Uint8Array.from([
      ...sig,
      ...chunk("IHDR", 13),
      ...chunk("pHYs", 9),
      ...chunk("IDAT"),
      ...chunk("IEND", 0),
    ]);
    expect(isPng(plain)).toBe(true);
    expect(pngHasColorInfo(plain)).toBe(false);
  });
});
