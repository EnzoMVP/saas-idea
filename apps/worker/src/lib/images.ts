// Processamento de imagem no worker: detecção de formato, normalização para sRGB 8 bits, versões web,
// HEIC (via heic-decode, WASM) e PDF → PNG a 300 DPI (pdftoppm). Ver docs/pesquisa-tecnica.md §5 e §6.
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import heicDecode from "heic-decode";
import sharp, { type Metadata, type Sharp } from "sharp";

const execFileAsync = promisify(execFile);

// VPS pequena: uma thread do libvips por imagem e sem cache (RAM previsível).
sharp.concurrency(1);
sharp.cache(false);

/** Erro com mensagem para a vendedora/cliente (vai para `cover_arts.error`). */
export class UserFacingError extends Error {
  override name = "UserFacingError";
}

/** Mensagem gravada no banco para um erro qualquer. */
export function errorMessage(err: unknown): string {
  if (err instanceof UserFacingError) return err.message;
  return "Não foi possível ler este arquivo. Ele pode estar corrompido ou num formato não suportado.";
}

export type SourceFormat =
  | "png"
  | "jpeg"
  | "webp"
  | "heic"
  | "avif"
  | "tiff"
  | "gif"
  | "pdf";

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

/** Formato pelos primeiros bytes (nunca pela extensão ou pelo Content-Type do navegador). */
export function detectFormat(bytes: Uint8Array): SourceFormat | null {
  if (bytes.length < 12) return null;
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpeg";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP")
    return "webp";
  if (ascii(bytes, 0, 5) === "%PDF-") return "pdf";
  if (ascii(bytes, 0, 4) === "GIF8") return "gif";
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[3] === 0x2a)
  )
    return "tiff";
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    if (brand === "avif" || brand === "avis") return "avif";
    if (
      ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(
        brand,
      )
    )
      return "heic";
  }
  return null;
}

/** O perfil ICC embutido é sRGB? (procura "sRGB" na tag de descrição; suficiente para os perfis comuns). */
export function iccLooksSrgb(icc: Uint8Array | undefined): boolean {
  if (!icc || icc.length < 132) return true;
  const buf = Buffer.from(icc);
  // Perfis v2 usam `desc` em ASCII; v4 usam `mluc` em UTF-16BE (remove os zeros intercalados).
  const text = `${buf.toString("latin1")}\n${buf.toString("latin1").replaceAll("\u0000", "")}`;
  return /sRGB|IEC61966-2[.-]1|IEC 61966-2-1/i.test(text);
}

/** Abre a imagem no sharp; HEIC é decodificado em JS (os binários do sharp não trazem HEVC). */
async function open(
  bytes: Uint8Array,
  format: SourceFormat,
  maxPixels: number,
): Promise<Sharp> {
  if (format === "heic") {
    let decoded: Awaited<ReturnType<typeof heicDecode>>;
    try {
      decoded = await heicDecode({ buffer: bytes });
    } catch {
      throw new UserFacingError(
        "Não conseguimos abrir esta foto HEIC. Tente exportar como JPG.",
      );
    }
    if (decoded.width * decoded.height > maxPixels) throw tooBig();
    return sharp(Buffer.from(decoded.data.buffer), {
      raw: { width: decoded.width, height: decoded.height, channels: 4 },
    });
  }
  return sharp(bytes, { limitInputPixels: maxPixels, failOn: "error" });
}

const tooBig = () =>
  new UserFacingError(
    "Imagem grande demais (mais de 150 megapixels). Reduza o tamanho e envie de novo.",
  );

export const MAX_PIXELS = 150_000_000;

// ── Avisos de qualidade do arquivo enviado ──────────────────────────────────

/** Tabela de quantização de luminância padrão (JPEG Anexo K), base da escala de qualidade da libjpeg. */
const STD_LUMA_SUM = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16,
  24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109,
  103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
].reduce((a, b) => a + b, 0);

/**
 * Qualidade aproximada (1-100, escala da libjpeg/Photoshop "salvar para web") de um JPEG, pela tabela de
 * quantização de luminância. null se não achar a tabela.
 */
export function estimateJpegQuality(bytes: Uint8Array): number | null {
  let i = 2;
  while (i + 4 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1] ?? 0;
    const length = ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0);
    if (marker === 0xda) return null; // começou a imagem: sem DQT
    if (marker === 0xdb) {
      let p = i + 4;
      const end = i + 2 + length;
      while (p < end) {
        const pq = (bytes[p] ?? 0) >> 4;
        const tq = (bytes[p] ?? 0) & 0x0f;
        let sum = 0;
        for (let k = 0; k < 64; k++)
          sum +=
            pq === 0
              ? (bytes[p + 1 + k] ?? 0)
              : ((bytes[p + 1 + 2 * k] ?? 0) << 8) |
                (bytes[p + 2 + 2 * k] ?? 0);
        if (tq === 0) {
          const scale = (sum * 100) / STD_LUMA_SUM;
          const q = scale <= 100 ? (200 - scale) / 2 : 5000 / scale;
          return Math.max(1, Math.min(100, Math.round(q)));
        }
        p += 1 + 64 * (pq === 0 ? 1 : 2);
      }
    }
    i += 2 + length;
  }
  return null;
}

/** WebP com compressão (VP8) em vez de sem perda (VP8L). */
export function isLossyWebp(bytes: Uint8Array): boolean {
  const text = String.fromCharCode(
    ...bytes.subarray(12, Math.min(bytes.length, 4096)),
  );
  return text.includes("VP8 ") && !text.includes("VP8L");
}

/** Abaixo disto o JPG costuma mostrar quadradinhos e borrões em volta de traços na impressão. */
export const JPEG_LOW_QUALITY = 85;

/** Avisos (em português) sobre o arquivo como ele veio: perda que já existe ou que a conversão causa. */
export function qualityNotes(
  bytes: Uint8Array,
  format: SourceFormat,
  meta: Pick<Metadata, "space" | "depth">,
): string[] {
  const notes: string[] = [];
  if (format === "jpeg") {
    const q = estimateJpegQuality(bytes);
    if (q !== null && q < JPEG_LOW_QUALITY)
      notes.push(
        `JPG muito comprimido (qualidade ~${q} de 100): pode sair com borrões e quadradinhos em volta dos traços. Se tiver o arquivo original, envie em PNG ou JPG na qualidade máxima.`,
      );
  }
  if (format === "gif")
    notes.push(
      "GIF guarda só 256 cores: degradês podem sair em faixas. Se tiver o original, envie em PNG.",
    );
  if (format === "webp" && isLossyWebp(bytes))
    notes.push(
      "WebP com compressão: a imagem já perdeu detalhes ao ser salva assim. Se tiver o original, envie em PNG.",
    );
  if (meta.space === "cmyk")
    notes.push(
      "A imagem estava em CMYK (cores de gráfica) e foi convertida para RGB, que é o que a impressora jato de tinta usa: algumas cores podem mudar um pouco. Confira a prévia.",
    );
  return notes;
}

export interface NormalizedImage {
  data: Buffer;
  ext: "png" | "jpg";
  contentType: "image/png" | "image/jpeg";
  width: number;
  height: number;
  hasAlpha: boolean;
  /** false = o arquivo já estava em sRGB 8 bits e foi mantido byte a byte (sem perda). */
  reencoded: boolean;
  /** Avisos de qualidade do arquivo enviado (vazio = nada a avisar). */
  qualityNotes: string[];
}

/**
 * Normaliza um original para o PDF: sRGB, 8 bits, orientação EXIF aplicada.
 * Arquivos que já estão certos (JPEG ou PNG sRGB 8 bits, sem rotação) são mantidos byte a byte.
 * O resto (CMYK, outro perfil, rotação EXIF, 16 bits, WebP/TIFF/GIF/AVIF/HEIC) vira PNG, sem perda nenhuma.
 */
export async function normalizeOriginal(
  bytes: Uint8Array,
  maxPixels = MAX_PIXELS,
): Promise<NormalizedImage> {
  const format = detectFormat(bytes);
  if (!format || format === "pdf")
    throw new UserFacingError(
      "Formato não suportado. Use PNG ou JPG (ou PDF dentro do .zip).",
    );

  const image = await open(bytes, format, maxPixels);
  let meta: Metadata;
  try {
    meta = await image.metadata();
  } catch (err) {
    if (err instanceof Error && /pixel limit/i.test(err.message))
      throw tooBig();
    throw new UserFacingError(
      "Não foi possível ler esta imagem. O arquivo pode estar corrompido.",
    );
  }
  if (meta.width * meta.height > maxPixels) throw tooBig();

  const hasAlpha = meta.hasAlpha === true;
  if (format !== "heic") await assertDecodes(bytes, maxPixels);
  const notes = qualityNotes(bytes, format, meta);
  const cleanSrgb8 =
    meta.space === "srgb" &&
    meta.depth === "uchar" &&
    (meta.orientation ?? 1) === 1 &&
    (!meta.hasProfile || iccLooksSrgb(meta.icc));

  if (format === "jpeg" && cleanSrgb8 && meta.channels === 3) {
    return {
      data: Buffer.from(bytes),
      ext: "jpg",
      contentType: "image/jpeg",
      width: meta.width,
      height: meta.height,
      hasAlpha: false,
      reencoded: false,
      qualityNotes: notes,
    };
  }
  if (format === "png" && cleanSrgb8) {
    return {
      data: Buffer.from(bytes),
      ext: "png",
      contentType: "image/png",
      width: meta.width,
      height: meta.height,
      hasAlpha,
      reencoded: false,
      qualityNotes: notes,
    };
  }

  const pipeline = image
    .autoOrient()
    .toColourspace("srgb")
    .withIccProfile("srgb");
  // Sempre PNG (sem perda): converter não pode somar uma segunda compressão JPG à do arquivo enviado.
  try {
    const { data, info } = await pipeline
      .png({ compressionLevel: 6, adaptiveFiltering: true })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      ext: "png",
      contentType: "image/png",
      width: info.width,
      height: info.height,
      hasAlpha: info.channels === 4,
      reencoded: true,
      qualityNotes: notes,
    };
  } catch (err) {
    if (err instanceof UserFacingError) throw err;
    throw new UserFacingError(
      "Não foi possível converter esta imagem. O arquivo pode estar corrompido.",
    );
  }
}

/**
 * Decodifica a imagem inteira (reduzida, em streaming: pouca RAM) para pegar arquivos truncados ou
 * corrompidos antes de aceitá-los — o cabeçalho sozinho pode estar perfeito.
 */
async function assertDecodes(bytes: Uint8Array, maxPixels: number) {
  try {
    await sharp(bytes, { limitInputPixels: maxPixels, failOn: "truncated" })
      .resize(64, 64, { fit: "inside" })
      .raw()
      .toBuffer();
  } catch {
    throw new UserFacingError(
      "Este arquivo está incompleto ou corrompido. Exporte de novo e envie outra vez.",
    );
  }
}

/** Versão web (WebP) que cabe num quadrado de `maxSide` px. Nunca amplia. */
export async function webVariant(
  normalized: Uint8Array,
  maxSide: number,
  quality = 82,
): Promise<Buffer> {
  return sharp(normalized, { limitInputPixels: MAX_PIXELS })
    .resize({
      width: maxSide,
      height: maxSide,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality, effort: 4 })
    .toBuffer();
}

/** Tamanhos das versões geradas para o navegador. */
export const WEB_MAX_SIDE = 1200;
export const THUMB_MAX_SIDE = 400;
/** Imagem da cliente: o editor mostra em tela cheia no celular. */
export const CUSTOMER_WEB_MAX_SIDE = 1600;

// ── PDF → PNG (pdftoppm, poppler-utils) ──────────────────────────────────────

export const PDF_DPI = 300;
export const PDF_MAX_PAGES = 50;

interface PdftoppmRunner {
  /** Executa pdftoppm com argumentos relativos a `workDir` (montado em /work no modo docker). */
  run(workDir: string, args: string[], timeoutMs: number): Promise<void>;
  describe: string;
}

let runner: Promise<PdftoppmRunner | null> | undefined;

/**
 * Onde está o pdftoppm. Produção (Dockerfile do worker): `apt-get install poppler-utils`.
 * Desenvolvimento sem poppler (Windows): `PDFTOPPM_DOCKER_IMAGE=capaki-pdftoppm` usa um container
 * (ver infra/dev/pdftoppm.Dockerfile). Sem nenhum dos dois, PDFs falham com mensagem clara.
 */
export function resolvePdftoppm(): Promise<PdftoppmRunner | null> {
  runner ??= (async () => {
    const bin = process.env.PDFTOPPM_BIN ?? "pdftoppm";
    try {
      await execFileAsync(bin, ["-v"], { timeout: 10_000 });
      return local(bin);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") return local(bin);
    }
    const image = process.env.PDFTOPPM_DOCKER_IMAGE;
    if (image) {
      return {
        describe: `docker:${image}`,
        async run(workDir, args, timeoutMs) {
          await execFileAsync(
            "docker",
            [
              "run",
              "--rm",
              "--network",
              "none",
              "-v",
              `${workDir}:/work`,
              image,
              "pdftoppm",
              ...args.map((a) =>
                a.replace(workDir, "/work").replaceAll("\\", "/"),
              ),
            ],
            { timeout: timeoutMs },
          );
        },
      };
    }
    console.warn(
      "[worker] pdftoppm não encontrado: PDFs dentro de .zip vão falhar. Instale poppler-utils (ver apps/worker/README.md).",
    );
    return null;
  })();
  return runner;
}

function local(bin: string): PdftoppmRunner {
  return {
    describe: bin,
    async run(_workDir, args, timeoutMs) {
      await execFileAsync(bin, args, { timeout: timeoutMs });
    },
  };
}

/**
 * Rasteriza as páginas de um PDF a 300 DPI (caixa de corte) e chama `onPage` com cada PNG, uma por vez
 * (nunca todas na memória). Devolve o número de páginas.
 */
export async function rasterizePdf(
  pdf: Uint8Array,
  onPage: (png: Buffer, pageNumber: number) => Promise<void>,
  opts: { dpi?: number; maxPages?: number } = {},
): Promise<number> {
  const pdftoppm = await resolvePdftoppm();
  if (!pdftoppm)
    throw new UserFacingError(
      "Ainda não conseguimos ler PDF neste servidor. Envie as capas em PNG ou JPG.",
    );
  const dpi = opts.dpi ?? PDF_DPI;
  const maxPages = opts.maxPages ?? PDF_MAX_PAGES;
  const dir = await mkdtemp(join(tmpdir(), "capaki-pdf-"));
  try {
    const input = join(dir, "in.pdf");
    await writeFile(input, pdf);
    try {
      await pdftoppm.run(
        dir,
        [
          "-r",
          String(dpi),
          "-png",
          "-cropbox",
          "-aa",
          "yes",
          "-aaVector",
          "yes",
          "-f",
          "1",
          "-l",
          String(maxPages),
          input,
          join(dir, "page"),
        ],
        60_000 + maxPages * 20_000,
      );
    } catch {
      throw new UserFacingError(
        "Não foi possível ler este PDF. Ele pode estar protegido por senha ou corrompido.",
      );
    }
    const pages = (await readdir(dir))
      .filter((f) => /^page-\d+\.png$/.test(f))
      .sort((a, b) => pageNo(a) - pageNo(b));
    if (pages.length === 0)
      throw new UserFacingError("Este PDF não tem páginas.");
    for (const file of pages) {
      const path = join(dir, file);
      await onPage(await readFile(path), pageNo(file));
      await rm(path);
    }
    return pages.length;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const pageNo = (file: string) => Number(/(\d+)\.png$/.exec(file)?.[1] ?? 0);
