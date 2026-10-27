// Lê largura × altura do cabeçalho de PNG, JPEG e WebP sem decodificar a imagem (rápido e sem RAM).
// JPEG com orientação EXIF 5–8 (foto de celular "deitada") tem largura e altura trocadas, como o servidor faz.

export interface ImageHeader {
  format: "png" | "jpeg" | "webp";
  width: number;
  height: number;
}

const u16be = (b: Uint8Array, o: number) =>
  ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u16le = (b: Uint8Array, o: number) =>
  (b[o] ?? 0) | ((b[o + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, o: number) =>
  (b[o] ?? 0) | ((b[o + 1] ?? 0) << 8) | ((b[o + 2] ?? 0) << 16);
const u32be = (b: Uint8Array, o: number) =>
  (((b[o] ?? 0) << 24) >>> 0) +
  ((b[o + 1] ?? 0) << 16) +
  ((b[o + 2] ?? 0) << 8) +
  (b[o + 3] ?? 0);
const ascii = (b: Uint8Array, o: number, n: number) =>
  String.fromCharCode(...b.subarray(o, o + n));

/** Orientação EXIF (1–8) de um segmento APP1 "Exif"; 1 se ausente. */
function exifOrientation(b: Uint8Array, start: number, end: number): number {
  if (ascii(b, start, 6) !== "Exif\0\0") return 1;
  const tiff = start + 6;
  const le = ascii(b, tiff, 2) === "II";
  const r16 = (o: number) => (le ? u16le(b, o) : u16be(b, o));
  const r32 = (o: number) =>
    le ? (u16le(b, o) | (u16le(b, o + 2) << 16)) >>> 0 : u32be(b, o);
  const ifd = tiff + r32(tiff + 4);
  if (ifd + 2 > end) return 1;
  const count = r16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) break;
    if (r16(entry) === 0x0112) {
      const v = r16(entry + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

function jpegSize(b: Uint8Array): ImageHeader | null {
  let o = 2;
  let orientation = 1;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) return null;
    let marker = b[o + 1] ?? 0;
    while (marker === 0xff && o + 2 < b.length) {
      o++;
      marker = b[o + 1] ?? 0;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      o += 2;
      continue;
    }
    const len = u16be(b, o + 2);
    if (len < 2) return null;
    if (marker === 0xe1) orientation = exifOrientation(b, o + 4, o + 2 + len);
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      if (o + 9 > b.length) return null;
      const height = u16be(b, o + 5);
      const width = u16be(b, o + 7);
      const swap = orientation >= 5;
      return {
        format: "jpeg",
        width: swap ? height : width,
        height: swap ? width : height,
      };
    }
    o += 2 + len;
  }
  return null;
}

/** Tamanho em pixels pelo cabeçalho, ou null se não deu para ler com os bytes disponíveis. */
export function readImageSize(b: Uint8Array): ImageHeader | null {
  if (b.length < 30) return null;
  if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && ascii(b, 12, 4) === "IHDR")
    return { format: "png", width: u32be(b, 16), height: u32be(b, 20) };
  if (b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    const chunk = ascii(b, 12, 4);
    if (chunk === "VP8 ")
      return {
        format: "webp",
        width: u16le(b, 26) & 0x3fff,
        height: u16le(b, 28) & 0x3fff,
      };
    if (chunk === "VP8L") {
      const bits =
        (b[21] ?? 0) |
        ((b[22] ?? 0) << 8) |
        ((b[23] ?? 0) << 16) |
        ((b[24] ?? 0) << 24);
      return {
        format: "webp",
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
    if (chunk === "VP8X")
      return {
        format: "webp",
        width: u24le(b, 24) + 1,
        height: u24le(b, 27) + 1,
      };
  }
  return null;
}
