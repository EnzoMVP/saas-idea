import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  detectFormat,
  estimateJpegQuality,
  iccLooksSrgb,
  isLossyWebp,
  JPEG_LOW_QUALITY,
  normalizeOriginal,
  resolvePdftoppm,
  UserFacingError,
  webVariant,
} from "./images";

const pattern = (width: number, height: number, channels: 3 | 4 = 3) => {
  const data = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      data[i] = (x * 7) % 256;
      data[i + 1] = (y * 5) % 256;
      data[i + 2] = ((x + y) * 3) % 256;
      if (channels === 4) data[i + 3] = x < width / 2 ? 255 : 128;
    }
  return sharp(data, { raw: { width, height, channels } });
};

describe("detectFormat", () => {
  it("reconhece pelos bytes iniciais", async () => {
    const png = await pattern(8, 8).png().toBuffer();
    const jpg = await pattern(8, 8).jpeg().toBuffer();
    const webp = await pattern(8, 8).webp().toBuffer();
    expect(detectFormat(png)).toBe("png");
    expect(detectFormat(jpg)).toBe("jpeg");
    expect(detectFormat(webp)).toBe("webp");
    expect(detectFormat(Buffer.from("%PDF-1.7\n%âãÏÓ\n"))).toBe("pdf");
    const heic = Buffer.alloc(16);
    heic.write("ftypheic", 4, "latin1");
    expect(detectFormat(heic)).toBe("heic");
    heic.write("ftypmif1", 4, "latin1");
    expect(detectFormat(heic)).toBe("heic");
    heic.write("ftypavif", 4, "latin1");
    expect(detectFormat(heic)).toBe("avif");
    expect(detectFormat(Buffer.from("PK\u0003\u0004 not an image"))).toBeNull();
    expect(detectFormat(Buffer.alloc(3))).toBeNull();
  });
});

describe("iccLooksSrgb", () => {
  it("aceita ausência de perfil e perfis sRGB", async () => {
    expect(iccLooksSrgb(undefined)).toBe(true);
    const withSrgb = await pattern(8, 8)
      .withIccProfile("srgb")
      .png()
      .toBuffer();
    expect(iccLooksSrgb((await sharp(withSrgb).metadata()).icc)).toBe(true);
    const withP3 = await pattern(8, 8).withIccProfile("p3").png().toBuffer();
    expect(iccLooksSrgb((await sharp(withP3).metadata()).icc)).toBe(false);
  });
});

describe("normalizeOriginal", () => {
  it("mantém byte a byte um PNG sRGB de 8 bits (sem perda)", async () => {
    const png = await pattern(190, 260).png().toBuffer();
    const n = await normalizeOriginal(png);
    expect(n.reencoded).toBe(false);
    expect(n.data.equals(png)).toBe(true);
    expect([n.ext, n.width, n.height]).toEqual(["png", 190, 260]);
  });

  it("mantém um JPEG sRGB sem rotação", async () => {
    const jpg = await pattern(120, 80).jpeg({ quality: 90 }).toBuffer();
    const n = await normalizeOriginal(jpg);
    expect(n.reencoded).toBe(false);
    expect(n.ext).toBe("jpg");
  });

  it("converte PNG de 16 bits para 8 bits sRGB, sem perder o tamanho", async () => {
    const png16 = await pattern(64, 48).toColourspace("rgb16").png().toBuffer();
    expect((await sharp(png16).metadata()).depth).toBe("ushort");
    const n = await normalizeOriginal(png16);
    expect(n.reencoded).toBe(true);
    const meta = await sharp(n.data).metadata();
    expect([meta.format, meta.depth, meta.space]).toEqual([
      "png",
      "uchar",
      "srgb",
    ]);
    expect([meta.width, meta.height]).toEqual([64, 48]);
  });

  it("aplica a orientação EXIF (foto de celular deitada)", async () => {
    const rotated = await pattern(300, 200)
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const n = await normalizeOriginal(rotated);
    expect(n.reencoded).toBe(true);
    expect([n.width, n.height]).toEqual([200, 300]);
    expect((await sharp(n.data).metadata()).orientation ?? 1).toBe(1);
  });

  it("converte CMYK e Display P3 para sRGB com perfil embutido", async () => {
    const cmyk = await pattern(40, 40).toColourspace("cmyk").jpeg().toBuffer();
    expect((await sharp(cmyk).metadata()).space).toBe("cmyk");
    const fromCmyk = await normalizeOriginal(cmyk);
    const m1 = await sharp(fromCmyk.data).metadata();
    // Conversão vira PNG (sem somar uma segunda compressão JPG) e avisa da mudança de cor.
    expect([m1.space, m1.channels, fromCmyk.ext]).toEqual(["srgb", 3, "png"]);
    expect(fromCmyk.qualityNotes.join(" ")).toMatch(/CMYK/);
    expect(iccLooksSrgb(m1.icc)).toBe(true);

    const p3 = await pattern(40, 40).withIccProfile("p3").png().toBuffer();
    const fromP3 = await normalizeOriginal(p3);
    expect(fromP3.reencoded).toBe(true);
    expect(iccLooksSrgb((await sharp(fromP3.data).metadata()).icc)).toBe(true);
  });

  it("WebP vira PNG e a transparência é preservada", async () => {
    const webp = await pattern(50, 50, 4).webp({ lossless: true }).toBuffer();
    const n = await normalizeOriginal(webp);
    expect([n.ext, n.hasAlpha]).toEqual(["png", true]);
  });

  it("recusa formatos desconhecidos, PDF e imagens grandes demais com mensagem amigável", async () => {
    await expect(
      normalizeOriginal(Buffer.from("isto não é uma imagem")),
    ).rejects.toThrow(UserFacingError);
    await expect(
      normalizeOriginal(Buffer.from("%PDF-1.7 xxxxxxxx")),
    ).rejects.toThrow(/Formato não suportado/);
    const png = await pattern(100, 100).png().toBuffer();
    await expect(normalizeOriginal(png, 5_000)).rejects.toThrow(
      /grande demais/,
    );
  });

  it("arquivo truncado vira erro amigável", async () => {
    const png = await pattern(200, 200).png().toBuffer();
    await expect(normalizeOriginal(png.subarray(0, 200))).rejects.toThrow(
      UserFacingError,
    );
  });
});

describe("webVariant", () => {
  it("reduz para caber no quadrado e nunca amplia", async () => {
    const png = await pattern(1900, 2600).png().toBuffer();
    const web = await webVariant(png, 1200);
    const m = await sharp(web).metadata();
    expect([m.format, m.width, m.height]).toEqual(["webp", 877, 1200]);
    const small = await webVariant(
      await pattern(300, 200).png().toBuffer(),
      1200,
    );
    const m2 = await sharp(small).metadata();
    expect([m2.width, m2.height]).toEqual([300, 200]);
  });
});

describe("pdftoppm", () => {
  it("informa se o rasterizador de PDF está disponível", async () => {
    const r = await resolvePdftoppm();
    // Sem poppler local nem PDFTOPPM_DOCKER_IMAGE o resultado é null (PDFs falham com mensagem clara).
    expect(r === null || typeof r.describe === "string").toBe(true);
  });
});

describe("avisos de qualidade do arquivo enviado", () => {
  it("estima a qualidade do JPG pela tabela de quantização", async () => {
    for (const q of [50, 75, 85, 95]) {
      const jpg = await pattern(64, 64).jpeg({ quality: q }).toBuffer();
      expect(Math.abs((estimateJpegQuality(jpg) ?? 0) - q)).toBeLessThanOrEqual(
        2,
      );
    }
  });

  it("JPG muito comprimido: guarda igual, mas avisa", async () => {
    const jpg = await pattern(120, 80).jpeg({ quality: 60 }).toBuffer();
    const n = await normalizeOriginal(jpg);
    expect(n.reencoded).toBe(false);
    expect(n.qualityNotes).toHaveLength(1);
    expect(n.qualityNotes[0]).toMatch(/JPG muito comprimido \(qualidade ~60/);
  });

  it("JPG bom e PNG não geram aviso", async () => {
    const jpg = await pattern(120, 80)
      .jpeg({ quality: JPEG_LOW_QUALITY + 5 })
      .toBuffer();
    expect((await normalizeOriginal(jpg)).qualityNotes).toEqual([]);
    const png = await pattern(120, 80).png().toBuffer();
    expect((await normalizeOriginal(png)).qualityNotes).toEqual([]);
  });

  it("GIF e WebP com compressão avisam; WebP sem perda não", async () => {
    const gif = await pattern(60, 60).gif().toBuffer();
    expect((await normalizeOriginal(gif)).qualityNotes.join(" ")).toMatch(
      /256 cores/,
    );
    const lossy = await pattern(60, 60).webp({ quality: 80 }).toBuffer();
    expect(isLossyWebp(lossy)).toBe(true);
    expect((await normalizeOriginal(lossy)).qualityNotes.join(" ")).toMatch(
      /WebP com compressão/,
    );
    const lossless = await pattern(60, 60).webp({ lossless: true }).toBuffer();
    expect(isLossyWebp(lossless)).toBe(false);
    expect((await normalizeOriginal(lossless)).qualityNotes).toEqual([]);
  });

  it("foto girada (EXIF) é regravada sem perda nenhuma: mesmos pixels, só girados", async () => {
    const jpg = await pattern(300, 200).jpeg({ quality: 95 }).toBuffer();
    const rotated = await sharp(jpg)
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const n = await normalizeOriginal(rotated);
    expect(n.ext).toBe("png");
    const expected = await sharp(rotated).rotate().raw().toBuffer();
    const got = await sharp(n.data).removeAlpha().raw().toBuffer();
    let maxDiff = 0;
    for (let i = 0; i < got.length; i++)
      maxDiff = Math.max(maxDiff, Math.abs((got[i] ?? 0) - (expected[i] ?? 0)));
    expect(maxDiff).toBeLessThanOrEqual(1);
  });
});
