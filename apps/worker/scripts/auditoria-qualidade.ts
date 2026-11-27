// Auditoria de qualidade de ponta a ponta (capa → PDF de impressão), com o código de produção:
//   1. envio: normalizeOriginal (o original é guardado sem perda?);
//   2. PDF: resampleForPrint + renderItemPdf → imagem embutida (DPI real e PSNR contra o original);
//   3. medidas: o PDF é rasterizado a 300 DPI pelo poppler e a peça é medida em pixels → mm.
// Uso: pnpm -F @capaki/worker audit:qualidade   (precisa de pdftoppm/pdfimages, ou Docker com capaki-pdftoppm)

import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type CoverType,
  DEFAULT_SPEC,
  type PrintSpec,
  SIZE_PRESETS,
} from "@capaki/print-engine";
import {
  type OrderPdfInput,
  prepareOrder,
  renderItemPdf,
} from "@capaki/print-engine/pdf";
import sharp from "sharp";
import { normalizeOriginal } from "../src/lib/images";
import {
  imageUses,
  resampleForPrint,
  targetSizes,
} from "../src/lib/pdf-assets";

const DOCKER_IMAGE = process.env.PDFTOPPM_DOCKER_IMAGE ?? "capaki-pdftoppm";
const work = mkdtempSync(join(tmpdir(), "capaki-audit-"));

function poppler(tool: string, args: string[]): string {
  try {
    return execFileSync(tool, args, { encoding: "utf8" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  const inDocker = args.map((a) =>
    a.replace(work, "/work").replaceAll("\\", "/"),
  );
  return execFileSync(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      "none",
      "-v",
      `${work}:/work`,
      DOCKER_IMAGE,
      tool,
      ...inDocker,
    ],
    { encoding: "utf8" },
  );
}

// ── Imagens de teste ────────────────────────────────────────────────────────

/** Ilustração com detalhe fino (traços de 1 px, texto pequeno): onde perda de qualidade aparece primeiro. */
async function illustration(w: number, h: number): Promise<Buffer> {
  const lines = Array.from({ length: 120 }, (_, i) => {
    const y = 40 + i * ((h - 80) / 120);
    return `<line x1="40" y1="${y.toFixed(1)}" x2="${w - 40}" y2="${(y + 30).toFixed(1)}" stroke="#${(i * 9973).toString(16).padStart(6, "0").slice(-6)}" stroke-width="1"/>`;
  }).join("");
  const text = Array.from(
    { length: 40 },
    (_, i) =>
      `<text x="60" y="${120 + i * 70}" font-size="18" font-family="sans-serif" fill="#3a2a4a">Agenda 2027 · Ana Clara · detalhe fino ${i}</text>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#f6d9e2"/><circle cx="${w / 2}" cy="${h / 2}" r="${w / 3}" fill="#bfe3d8"/>${lines}${text}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** "Foto": ruído suavizado + gradiente (textura contínua, como uma foto). */
async function photo(w: number, h: number): Promise<Buffer> {
  const raw = Buffer.alloc(w * h * 3);
  let seed = 7;
  for (let i = 0; i < raw.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const p = Math.floor(i / 3);
    raw[i] = ((seed >> 16) & 0x3f) + ((p % w) / w) * 150 + (i % 3) * 30;
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .blur(1.2)
    .jpeg({ quality: 97, chromaSubsampling: "4:4:4" })
    .toBuffer();
}

// ── Medidas ─────────────────────────────────────────────────────────────────

function spec(
  trimWidth: number,
  trimHeight: number,
  coverType: CoverType,
): PrintSpec {
  return { ...DEFAULT_SPEC, trimWidth, trimHeight, coverType };
}

function input(
  s: PrintSpec,
  art: Uint8Array,
  pixelSize: { width: number; height: number },
): OrderPdfInput {
  return {
    order: {
      number: 1,
      createdAt: "2026-11-27T12:00:00Z",
      customerName: "Auditoria",
      customerWhatsapp: "(21) 90000-0000",
      totalCents: 0,
    },
    items: [
      {
        productName: "Teste",
        sizeLabel: `${s.trimWidth}×${s.trimHeight}`,
        spec: s,
        quantity: 1,
        options: [],
        design: {
          background: { kind: "art", artId: "art", pixelSize },
          backCover: { kind: "same_as_front" },
          textBoxes: [],
        },
      },
    ],
    assets: { images: { art }, fonts: {} },
  };
}

/** PSNR (dB) entre duas imagens RGB do mesmo tamanho. ≥ 40 dB = diferença invisível a olho nu. */
async function psnr(
  a: Buffer,
  b: Buffer,
  w: number,
  h: number,
): Promise<number> {
  const [ra, rb] = await Promise.all(
    [a, b].map((x) =>
      sharp(x).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer(),
    ),
  );
  let se = 0;
  for (let i = 0; i < ra!.length; i++) se += (ra![i]! - rb![i]!) ** 2;
  const mse = se / ra!.length;
  return mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
}

/** Caixas (em px) das regiões vermelhas de uma página rasterizada. */
async function redBoxes(png: string) {
  const { data, info } = await sharp(png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const red = (i: number) =>
    data[i * 3]! > 200 && data[i * 3 + 1]! < 80 && data[i * 3 + 2]! < 80;
  const seen = new Uint8Array(W * H);
  const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let p = 0; p < W * H; p++) {
    if (seen[p] || !red(p)) continue;
    const box = { x0: W, y0: H, x1: 0, y1: 0 };
    const stack = [p];
    seen[p] = 1;
    while (stack.length) {
      const q = stack.pop()!;
      const x = q % W;
      const y = (q - x) / W;
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
      for (const n of [q - 1, q + 1, q - W, q + W])
        if (n >= 0 && n < W * H && !seen[n] && red(n)) {
          seen[n] = 1;
          stack.push(n);
        }
    }
    if ((box.x1 - box.x0) * (box.y1 - box.y0) > 10_000) boxes.push(box);
  }
  return { boxes, W, H };
}

const pxToMm = (px: number) => (px / 300) * 25.4;

async function main() {
  const failures: string[] = [];
  const sources = {
    "ilustração PNG 2600×3600": await illustration(2600, 3600),
    "foto JPG 2400×3300": await photo(2400, 3300),
    "pequena PNG 700×1000": await illustration(700, 1000),
  };

  console.log("\n1) Envio da capa: o original fica sem perda?");
  const normalized: Record<
    string,
    Awaited<ReturnType<typeof normalizeOriginal>>
  > = {};
  for (const [name, bytes] of Object.entries(sources)) {
    const n = await normalizeOriginal(bytes);
    normalized[name] = n;
    const same = Buffer.compare(n.data, bytes) === 0;
    console.log(
      `   ${name}: ${same ? "guardado byte a byte (sem perda)" : `REGRAVADO (${n.ext})`}`,
    );
    if (!same) failures.push(`${name}: original regravado no envio`);
  }

  const covers: CoverType[] = ["flexible", "hard_flush", "hard_wrap"];
  const specs = SIZE_PRESETS.flatMap((p) =>
    covers.map((c) => ({
      label: `${p.label} ${c}`,
      s: spec(p.trimWidth, p.trimHeight, c),
    })),
  );

  console.log(
    "\n2) PDF: DPI e qualidade da capa embutida (∞ = idêntica ao original; foto: ≥ 42 dB, a foto de teste é ruído puro, o pior caso)",
  );
  for (const { label, s } of specs) {
    for (const [name, n] of Object.entries(normalized)) {
      const pixelSize = { width: n.width, height: n.height };
      const design = input(s, new Uint8Array(), pixelSize).items[0]!.design;
      const size = targetSizes(imageUses(design, s)).get("art")!;
      const art = await resampleForPrint(n.data, size);
      const inp = input(s, art, pixelSize);
      const drawRect = (
        prepareOrder(inp)[0]!.front.background as {
          drawRect: { width: number };
        }
      ).drawRect;
      const pdfPath = join(work, "q.pdf");
      writeFileSync(pdfPath, await renderItemPdf(inp, 0));
      // O que está DENTRO do PDF (pdfimages lê o arquivo final).
      const list = poppler("pdfimages", ["-list", pdfPath])
        .split("\n")
        .slice(2)
        .filter(Boolean);
      // page num type width height color comp bpc enc interp object(2) x-ppi y-ppi size ratio
      const cols = list[0]!.trim().split(/\s+/);
      const [w, h, ppi] = [cols[3], cols[4], cols[12]];
      for (const f of readdirSync(work))
        if (f.startsWith("img")) rmSync(join(work, f));
      poppler("pdfimages", [
        "-j",
        "-png",
        "-f",
        "1",
        "-l",
        "1",
        pdfPath,
        join(work, "img"),
      ]);
      const extracted = readFileSync(
        join(work, readdirSync(work).find((f) => f.startsWith("img"))!),
      );
      const sourceDpi = n.width / (drawRect.width / 25.4);
      const expectedDpi = Math.min(300, sourceDpi);
      const dpi = Number(w) / (drawRect.width / 25.4);
      const q = await psnr(extracted, n.data, Number(w), Number(h));
      const ok =
        dpi >= expectedDpi - 1 &&
        q >= (name.startsWith("foto") ? 42 : Infinity);
      if (!ok)
        failures.push(
          `${label} · ${name}: ${dpi.toFixed(0)} DPI (esperado ${expectedDpi.toFixed(0)}), PSNR ${q.toFixed(1)} dB`,
        );
      console.log(
        `   ${ok ? "ok " : "ERRO"} ${label.padEnd(26)} ${name.padEnd(26)} ${w}×${h} px · ${dpi.toFixed(0)} DPI (poppler ${ppi}) · PSNR ${q.toFixed(1)} dB`,
      );
    }
  }

  console.log(
    "\n3) Medidas: PDF rasterizado a 300 DPI, peça medida em mm (tolerância 0,25 mm)",
  );
  const redArt = await sharp({
    create: { width: 2000, height: 2800, channels: 3, background: "#ff0000" },
  })
    .png()
    .toBuffer();
  for (const { label, s } of specs) {
    const inp = input(s, redArt, { width: 2000, height: 2800 });
    const prepared = prepareOrder(inp)[0]!;
    const excess = s.coverType === "hard_wrap" ? s.wrap : s.bleed;
    const pw = s.trimWidth + 2 * excess;
    const ph = s.trimHeight + 2 * excess;
    const pdfPath = join(work, "m.pdf");
    writeFileSync(pdfPath, await renderItemPdf(inp, 0));
    const dir = join(work, "pages");
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir);
    poppler("pdftoppm", ["-r", "300", "-png", pdfPath, join(dir, "p")]);
    const pieces: string[] = [];
    let ok = true;
    for (const f of readdirSync(dir).sort()) {
      const { boxes, W, H } = await redBoxes(join(dir, f));
      const sheet = `${pxToMm(W).toFixed(1)}×${pxToMm(H).toFixed(1)}`;
      for (const b of boxes) {
        const w = pxToMm(b.x1 - b.x0 + 1);
        const h = pxToMm(b.y1 - b.y0 + 1);
        const rotated = Math.abs(w - pw) > 2;
        const [ew, eh] = rotated ? [ph, pw] : [pw, ph];
        const good = Math.abs(w - ew) <= 0.25 && Math.abs(h - eh) <= 0.25;
        ok &&= good;
        pieces.push(
          `${w.toFixed(2)}×${h.toFixed(2)} mm${rotated ? " (girada)" : ""} na folha ${sheet}`,
        );
      }
    }
    ok &&= pieces.length === 2;
    if (!ok)
      failures.push(
        `${label}: medidas ${pieces.join(" | ")} (esperado ${pw}×${ph} mm, 2 peças)`,
      );
    console.log(
      `   ${ok ? "ok " : "ERRO"} ${label.padEnd(26)} esperado ${pw}×${ph} mm (folha ${prepared.spec.sheet}) → ${pieces.join(" | ")}`,
    );
  }

  rmSync(work, { recursive: true, force: true });
  console.log(
    failures.length
      ? `\n${failures.length} problema(s):\n- ${failures.join("\n- ")}`
      : "\nTudo certo.",
  );
  process.exit(failures.length ? 1 : 0);
}

await main();
