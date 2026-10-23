// Gerador mínimo de PNG RGB 8 bits (testes e script de amostra).

import { deflateSync } from "node:zlib";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export type Pixel = (x: number, y: number) => [number, number, number];

/** Codifica uma imagem RGB a partir de uma função de pixel. */
export function encodePng(
  width: number,
  height: number,
  pixel: Pixel,
): Uint8Array {
  const raw = new Uint8Array((width * 3 + 1) * height);
  let i = 0;
  for (let y = 0; y < height; y++) {
    raw[i++] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      raw[i++] = r;
      raw[i++] = g;
      raw[i++] = b;
    }
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", new Uint8Array(deflateSync(raw))),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * Imagem de teste: degradê, grade a cada 10% e uma seta apontando para cima no terço superior —
 * deixa fácil ver corte, espelhamento e rotação no PDF.
 */
export function testPattern(width: number, height: number): Uint8Array {
  return encodePng(width, height, (x, y) => {
    const u = x / width;
    const v = y / height;
    const grid =
      x % Math.round(width / 10) < 3 || y % Math.round(height / 10) < 3;
    // Seta: triângulo + haste, centrada.
    const cx = Math.abs(u - 0.5);
    const head = v > 0.15 && v < 0.35 && cx < (v - 0.15) * 1.0;
    const shaft = v >= 0.35 && v < 0.55 && cx < 0.05;
    if (head || shaft) return [255, 255, 255];
    if (grid) return [40, 40, 40];
    if (u < 0.08 && v < 0.08) return [230, 30, 30]; // canto superior esquerdo vermelho
    return [Math.round(80 + 150 * u), Math.round(120 + 100 * v), 200];
  });
}
