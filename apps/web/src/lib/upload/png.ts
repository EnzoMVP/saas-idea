// Inspeção rápida de chunks PNG.

const COLOR_CHUNKS = new Set(["iCCP", "cHRM", "gAMA", "sRGB", "cICP"]);

/**
 * O PNG tem informação de cor (perfil ICC, gama, primárias)? O oxipng remove chunks auxiliares; num PNG
 * com perfil diferente de sRGB isso mudaria as cores. Nesses casos não otimizamos no navegador
 * (o servidor converte para sRGB corretamente).
 */
export function pngHasColorInfo(b: Uint8Array): boolean {
  let o = 8;
  while (o + 8 <= b.length) {
    const len =
      (((b[o] ?? 0) << 24) >>> 0) +
      ((b[o + 1] ?? 0) << 16) +
      ((b[o + 2] ?? 0) << 8) +
      (b[o + 3] ?? 0);
    const type = String.fromCharCode(
      b[o + 4] ?? 0,
      b[o + 5] ?? 0,
      b[o + 6] ?? 0,
      b[o + 7] ?? 0,
    );
    if (COLOR_CHUNKS.has(type)) return true;
    if (type === "IDAT" || type === "IEND") return false;
    o += 12 + len;
  }
  return false;
}

export const isPng = (b: Uint8Array) =>
  b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
