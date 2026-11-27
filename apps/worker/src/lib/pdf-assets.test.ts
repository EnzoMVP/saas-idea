import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { resampleForPrint } from "./pdf-assets";

const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50;

describe("resampleForPrint: imagem que vai para o PDF", () => {
  it("arte chapada vai sem perda (PNG), pixel a pixel igual", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="100%" height="100%" fill="#f6d9e2"/><circle cx="300" cy="400" r="200" fill="#bfe3d8"/><text x="40" y="80" font-size="20">Agenda 2027</text></svg>`;
    const art = await sharp(Buffer.from(svg)).png().toBuffer();
    const out = await resampleForPrint(art, { width: 600, height: 800 });
    expect(isPng(out)).toBe(true);
    const [a, b] = await Promise.all(
      [art, Buffer.from(out)].map((x) =>
        sharp(x).removeAlpha().raw().toBuffer(),
      ),
    );
    expect(a && b && Buffer.compare(a, b)).toBe(0);
  });

  it("foto (textura) vai em JPEG de alta qualidade, no tamanho pedido e nunca ampliada", async () => {
    const w = 800;
    const h = 1000;
    const raw = Buffer.alloc(w * h * 3);
    let s = 3;
    for (let i = 0; i < raw.length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const p = Math.floor(i / 3);
      raw[i] = ((s >> 16) & 0x3f) + ((p % w) / w) * 150 + (i % 3) * 30;
    }
    const photo = await sharp(raw, {
      raw: { width: w, height: h, channels: 3 },
    })
      .blur(1.2)
      .png()
      .toBuffer();
    const down = await resampleForPrint(photo, { width: 400, height: 500 });
    expect(isPng(down)).toBe(false);
    const meta = await sharp(down).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 400, 500]);
    const up = await sharp(
      await resampleForPrint(photo, { width: 1600, height: 2000 }),
    ).metadata();
    expect([up.width, up.height]).toEqual([w, h]);
  });
});
