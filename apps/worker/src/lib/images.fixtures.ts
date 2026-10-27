// Gera arquivos de teste realistas para o upload de capas (testes de integração e e2e do web).
// Uso: pnpm --filter @capaki/worker exec tsx src/lib/images.fixtures.ts [pasta]   (padrão: <raiz>/tmp/fixtures)
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  BlobWriter,
  configure,
  Uint8ArrayReader,
  ZipWriter,
} from "@zip.js/zip.js";
import sharp from "sharp";

configure({ useWebWorkers: false });

const PALETTES = [
  ["#f7d6e0", "#f2b5d4", "#7a4069"],
  ["#d8f3dc", "#95d5b2", "#2d6a4f"],
  ["#fde2e4", "#fad2e1", "#c9184a"],
  ["#e2eafc", "#abc4ff", "#1d3557"],
  ["#fff1e6", "#ffd7ba", "#9c6644"],
  ["#f1e9ff", "#cdb4db", "#5a189a"],
  ["#fefae0", "#e9edc9", "#606c38"],
  ["#e0fbfc", "#98c1d9", "#3d5a80"],
];

/** Capa com padrão (bolinhas/flores/listras) em SVG renderizado pelo sharp. */
export function patternSvg(width: number, height: number, i: number): string {
  const [bg, mid, ink] = PALETTES[i % PALETTES.length] ?? PALETTES[0] ?? [];
  const cell = Math.round(width / 9);
  const shapes = [
    `<circle cx="${cell / 2}" cy="${cell / 2}" r="${cell / 5}" fill="${mid}"/>`,
    `<g fill="${mid}">${[0, 72, 144, 216, 288]
      .map(
        (a) =>
          `<ellipse cx="${cell / 2}" cy="${cell / 2 - cell / 6}" rx="${cell / 10}" ry="${cell / 6}" transform="rotate(${a} ${cell / 2} ${cell / 2})"/>`,
      )
      .join(
        "",
      )}<circle cx="${cell / 2}" cy="${cell / 2}" r="${cell / 12}" fill="${ink}"/></g>`,
    `<rect x="0" y="0" width="${cell / 3}" height="${cell}" fill="${mid}"/>`,
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs><pattern id="p" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse">${shapes[i % shapes.length]}</pattern></defs>
  <rect width="100%" height="100%" fill="${bg}"/>
  <rect width="100%" height="100%" fill="url(#p)"/>
  <rect x="${width * 0.12}" y="${height * 0.62}" width="${width * 0.76}" height="${height * 0.2}" rx="${width * 0.04}" fill="#ffffff" opacity="0.75"/>
  <text x="50%" y="${height * 0.74}" font-family="Georgia, serif" font-size="${width / 14}" text-anchor="middle" fill="${ink}">Capa ${i + 1}</text>
</svg>`;
}

export async function patternPng(
  width: number,
  height: number,
  i: number,
  grain = false,
): Promise<Buffer> {
  let img = sharp(Buffer.from(patternSvg(width, height, i)));
  if (grain) {
    // Textura de papel: deixa o arquivo do tamanho de uma capa de verdade (vários MB).
    const noise = await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: "#808080",
        noise: { type: "gaussian", mean: 128, sigma: 18 },
      },
    })
      .png()
      .toBuffer();
    img = sharp(
      await img
        .composite([{ input: noise, blend: "soft-light" }])
        .png()
        .toBuffer(),
    );
  }
  return img
    .png({ compressionLevel: 3 }) // propositalmente pouco comprimido: o oxipng do navegador tem o que ganhar
    .toBuffer();
}

/** PDF mínimo (escrito à mão) com uma página por JPEG, cada página do tamanho de uma capa A5 com sangria. */
export function jpegPdf(
  pages: { jpeg: Buffer; width: number; height: number }[],
): Buffer {
  const wPt = (161 / 25.4) * 72;
  const hPt = (221 / 25.4) * 72;
  const objects: Buffer[] = [];
  const add = (b: Buffer | string) => {
    objects.push(typeof b === "string" ? Buffer.from(b, "latin1") : b);
    return objects.length;
  };
  const kids: number[] = [];
  // 1 = catálogo, 2 = páginas (preenchidos no fim)
  add("");
  add("");
  pages.forEach((p, i) => {
    const img = add(
      Buffer.concat([
        Buffer.from(
          `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
          "latin1",
        ),
        p.jpeg,
        Buffer.from("\nendstream", "latin1"),
      ]),
    );
    const content = `q ${wPt.toFixed(2)} 0 0 ${hPt.toFixed(2)} 0 0 cm /Im${i} Do Q`;
    const c = add(
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt.toFixed(2)} ${hPt.toFixed(2)}] /Resources << /XObject << /Im${i} ${img} 0 R >> >> /Contents ${c} 0 R >>`,
      ),
    );
  });
  objects[0] = Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1");
  objects[1] = Buffer.from(
    `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`,
    "latin1",
  );
  const chunks: Buffer[] = [
    Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1"),
  ];
  const offsets: number[] = [];
  let pos = chunks[0]?.length ?? 0;
  objects.forEach((o, i) => {
    offsets.push(pos);
    const b = Buffer.concat([
      Buffer.from(`${i + 1} 0 obj\n`, "latin1"),
      o,
      Buffer.from("\nendobj\n", "latin1"),
    ]);
    chunks.push(b);
    pos += b.length;
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join(
      "",
    )}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(chunks);
}

export interface FixtureSet {
  dir: string;
  zip: string;
  /** Imagens soltas (galeria). */
  loose: string[];
  customerJpeg: string;
  customerPng: string;
  corrupt: string;
}

export async function makeFixtures(
  dir: string,
  count = 8,
  grain = true,
): Promise<FixtureSet> {
  const looseDir = join(dir, "soltas");
  await mkdir(looseDir, { recursive: true });
  const files: { name: string; data: Uint8Array }[] = [];
  for (let i = 0; i < count; i++)
    files.push({
      name: `capas/tema-${i % 2 === 0 ? "flores" : "bolinhas"}/capa-${String(i + 1).padStart(2, "0")}.png`,
      data: await patternPng(1900, 2600, i, grain && i < 3),
    });
  for (let i = 0; i < 2; i++)
    files.push({
      name: `capas/baixa-resolucao-${i + 1}.png`,
      data: await patternPng(600, 800, i + 3),
    });
  files.push({
    name: "capas/foto-capa.jpg",
    data: await sharp(Buffer.from(patternSvg(1900, 2600, 5)))
      .jpeg({ quality: 90 })
      .toBuffer(),
  });
  const pdfPages = await Promise.all(
    [6, 7].map(async (i) => ({
      jpeg: await sharp(Buffer.from(patternSvg(1900, 2600, i)))
        .jpeg({ quality: 88 })
        .toBuffer(),
      width: 1900,
      height: 2600,
    })),
  );
  files.push({ name: "capas/kit-natal.pdf", data: jpegPdf(pdfPages) });
  // Repetida (mesmo conteúdo, outro nome) e lixo de sistema
  const first = files[0];
  if (first)
    files.push({ name: "capas/copia-da-capa-01.png", data: first.data });
  files.push({ name: "__MACOSX/capas/._capa-01.png", data: Buffer.from("x") });
  files.push({ name: "capas/.DS_Store", data: Buffer.from("x") });
  files.push({ name: "capas/leia-me.txt", data: Buffer.from("Capas da Ana") });

  const writer = new ZipWriter(new BlobWriter("application/zip"));
  for (const f of files)
    await writer.add(f.name, new Uint8ArrayReader(f.data), { level: 1 });
  const zip = join(dir, "capas.zip");
  await writeFile(zip, Buffer.from(await (await writer.close()).arrayBuffer()));

  const loose: string[] = [];
  for (const f of files.slice(0, 3).concat(files.slice(count, count + 1))) {
    const p = join(looseDir, f.name.split("/").pop() ?? "x.png");
    await writeFile(p, f.data);
    loose.push(p);
  }
  const customerJpeg = join(dir, "foto-cliente.jpg");
  await writeFile(
    customerJpeg,
    await sharp(Buffer.from(patternSvg(3024, 4032, 2)))
      .jpeg({ quality: 85 })
      .withMetadata({ orientation: 6 })
      .toBuffer(),
  );
  const customerPng = join(dir, "foto-cliente-pequena.png");
  await writeFile(customerPng, await patternPng(640, 900, 4));
  const corrupt = join(dir, "corrompida.png");
  await writeFile(corrupt, (await patternPng(400, 400, 1)).subarray(0, 300));
  return { dir, zip, loose, customerJpeg, customerPng, corrupt };
}

if (process.argv[1]?.endsWith("images.fixtures.ts")) {
  const dir = resolve(
    process.argv[2] ?? join(import.meta.dirname, "../../../../tmp/fixtures"),
  );
  const set = await makeFixtures(dir, Number(process.argv[3] ?? 8));
  console.log(JSON.stringify(set, null, 2));
}
