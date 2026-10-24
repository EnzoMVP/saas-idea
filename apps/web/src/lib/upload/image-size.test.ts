import { describe, expect, it } from "vitest";
import { readImageSize } from "./image-size";

const bytes = (...parts: (number[] | string)[]) =>
  Uint8Array.from(
    parts.flatMap((p) =>
      typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p,
    ),
  );
const be16 = (n: number) => [(n >> 8) & 255, n & 255];
const be32 = (n: number) => [
  (n >>> 24) & 255,
  (n >> 16) & 255,
  (n >> 8) & 255,
  n & 255,
];
const le16 = (n: number) => [n & 255, (n >> 8) & 255];
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const pad = (n: number) => new Array(n).fill(0);

const png = (w: number, h: number) =>
  bytes(
    [0x89],
    "PNG\r\n",
    [0x1a, 0x0a],
    be32(13),
    "IHDR",
    be32(w),
    be32(h),
    [8, 2, 0, 0, 0],
    pad(8),
  );

/** JPEG: SOI, APP1 Exif (orientação, big-endian), DQT falso, SOF0. */
function jpeg(
  w: number,
  h: number,
  orientation?: number,
  littleEndian = false,
) {
  const exif: number[] = [];
  if (orientation) {
    const r16 = littleEndian ? le16 : be16;
    const tiff = bytes(
      littleEndian ? "II" : "MM",
      r16(42),
      littleEndian ? [8, 0, 0, 0] : be32(8),
      r16(1), // 1 entrada
      r16(0x0112),
      r16(3),
      littleEndian ? [1, 0, 0, 0] : be32(1),
      r16(orientation),
      [0, 0],
      [0, 0, 0, 0],
    );
    const payload = [...bytes("Exif\0\0"), ...tiff];
    exif.push(0xff, 0xe1, ...be16(payload.length + 2), ...payload);
  }
  return bytes(
    [0xff, 0xd8],
    exif,
    [0xff, 0xdb],
    be16(5),
    [0, 1, 2],
    [0xff, 0xc0],
    be16(17),
    [8],
    be16(h),
    be16(w),
    [3],
    pad(9),
    pad(20),
  );
}

describe("readImageSize", () => {
  it("PNG", () => {
    expect(readImageSize(png(1900, 2600))).toEqual({
      format: "png",
      width: 1900,
      height: 2600,
    });
  });

  it("JPEG sem e com orientação EXIF", () => {
    expect(readImageSize(jpeg(4032, 3024))).toEqual({
      format: "jpeg",
      width: 4032,
      height: 3024,
    });
    expect(readImageSize(jpeg(4032, 3024, 1))).toMatchObject({
      width: 4032,
      height: 3024,
    });
    // 6 = girar 90°: o celular grava deitado, a foto é em pé.
    expect(readImageSize(jpeg(4032, 3024, 6))).toMatchObject({
      width: 3024,
      height: 4032,
    });
    expect(readImageSize(jpeg(4032, 3024, 8, true))).toMatchObject({
      width: 3024,
      height: 4032,
    });
    expect(readImageSize(jpeg(4032, 3024, 3, true))).toMatchObject({
      width: 4032,
      height: 3024,
    });
  });

  it("WebP com e sem perda e estendido", () => {
    const vp8 = bytes(
      "RIFF",
      pad(4),
      "WEBP",
      "VP8 ",
      pad(4),
      pad(6),
      le16(1200),
      le16(877),
      pad(10),
    );
    expect(readImageSize(vp8)).toEqual({
      format: "webp",
      width: 1200,
      height: 877,
    });
    const w = 1900 - 1;
    const h = 2600 - 1;
    const bits = w | (h << 14);
    const vp8l = bytes(
      "RIFF",
      pad(4),
      "WEBP",
      "VP8L",
      pad(4),
      [0x2f],
      [bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255],
      pad(10),
    );
    expect(readImageSize(vp8l)).toEqual({
      format: "webp",
      width: 1900,
      height: 2600,
    });
    const vp8x = bytes(
      "RIFF",
      pad(4),
      "WEBP",
      "VP8X",
      pad(4),
      pad(4),
      le24(399),
      le24(599),
      pad(4),
    );
    expect(readImageSize(vp8x)).toEqual({
      format: "webp",
      width: 400,
      height: 600,
    });
  });

  it("devolve null para lixo ou cabeçalho cortado", () => {
    expect(
      readImageSize(bytes("isto não é imagem nenhuma, não mesmo")),
    ).toBeNull();
    expect(readImageSize(jpeg(10, 10).subarray(0, 12))).toBeNull();
    expect(readImageSize(new Uint8Array(4))).toBeNull();
  });
});
