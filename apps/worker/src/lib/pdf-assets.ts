// Bytes que o PDF (e a miniatura) precisam: imagens reamostradas para 300 DPI efetivos e fontes.
// Regra do motor (cover-fit.ts / pdf/types.ts): coverFitRect → resampledPixelSize → sharp
// .rotate().resize().toColourspace("srgb") → PNG sem perda (arte) ou JPEG q97 (foto). Nunca amplia; nunca CMYK.

import { getSystemDb, schema } from "@capaki/db";
import { loadStoreFonts } from "@capaki/orders";
import {
  type BackgroundAdjust,
  type CoverDesign,
  coverFitRect,
  type PrintSpec,
  pieceGeometry,
  resampledPixelSize,
  type Size,
} from "@capaki/print-engine";
import type { PdfAssets } from "@capaki/print-engine/pdf";
import { getObjectBytes } from "@capaki/storage";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";

sharp.cache(false);
sharp.concurrency(1);

const { coverArts, customerUploads } = schema;

export interface ImageUse {
  /** artId ou uploadId (a chave usada no design). */
  id: string;
  kind: "art" | "upload";
  pixelSize: Size;
  adjust?: BackgroundAdjust;
  spec: PrintSpec;
}

/** Todas as imagens que um design desenha (frente e contracapa). */
export function imageUses(design: CoverDesign, spec: PrintSpec): ImageUse[] {
  const uses: ImageUse[] = [];
  const bg = design.background;
  if (bg.kind === "art")
    uses.push({
      id: bg.artId,
      kind: "art",
      pixelSize: bg.pixelSize,
      adjust: bg.adjust,
      spec,
    });
  if (bg.kind === "upload")
    uses.push({
      id: bg.uploadId,
      kind: "upload",
      pixelSize: bg.pixelSize,
      adjust: bg.adjust,
      spec,
    });
  const back = design.backCover;
  if (back.kind === "art")
    uses.push({
      id: back.artId,
      kind: "art",
      pixelSize: back.pixelSize,
      adjust: back.adjust,
      spec,
    });
  return uses;
}

/** Maior tamanho necessário de cada imagem entre todos os usos (a mesma arte pode ir em tamanhos diferentes). */
export function targetSizes(uses: readonly ImageUse[]): Map<string, Size> {
  const out = new Map<string, Size>();
  for (const u of uses) {
    const box = pieceGeometry(u.spec, "front").printBox;
    const size = resampledPixelSize(
      u.pixelSize,
      coverFitRect(u.pixelSize, box, u.adjust),
    );
    const prev = out.get(u.id);
    out.set(
      u.id,
      prev
        ? {
            width: Math.max(prev.width, size.width),
            height: Math.max(prev.height, size.height),
          }
        : size,
    );
  }
  return out;
}

export class MissingImageError extends Error {}

interface ImageSource {
  originalKey: string | null;
  webKey: string | null;
}

/** Onde estão os arquivos de cada imagem (artes da loja e imagens da cliente). */
export async function imageSources(
  storeId: string,
  uses: readonly ImageUse[],
): Promise<Map<string, ImageSource>> {
  const db = getSystemDb();
  const artIds = [
    ...new Set(uses.filter((u) => u.kind === "art").map((u) => u.id)),
  ];
  const uploadIds = [
    ...new Set(uses.filter((u) => u.kind === "upload").map((u) => u.id)),
  ];
  const map = new Map<string, ImageSource>();
  if (artIds.length)
    for (const a of await db
      .select({
        id: coverArts.id,
        originalKey: coverArts.originalKey,
        webKey: coverArts.webKey,
      })
      .from(coverArts)
      .where(
        and(eq(coverArts.storeId, storeId), inArray(coverArts.id, artIds)),
      ))
      map.set(a.id, a);
  if (uploadIds.length)
    for (const u of await db
      .select({
        id: customerUploads.id,
        originalKey: customerUploads.originalKey,
        webKey: customerUploads.webKey,
      })
      .from(customerUploads)
      .where(
        and(
          eq(customerUploads.storeId, storeId),
          inArray(customerUploads.id, uploadIds),
        ),
      ))
      map.set(u.id, u);
  return map;
}

/** Qualidade do JPEG no PDF quando a imagem é foto (≈ 46 dB de PSNR: diferença invisível na impressão). */
export const PRINT_JPEG_QUALITY = 97;
/** PNG (sem perda) é usado enquanto não passar disto × o tamanho do JPEG. */
const LOSSLESS_MAX_RATIO = 1.5;

/**
 * Original → imagem sRGB no tamanho pedido (sem ampliar), para embutir no PDF.
 * Ilustração/arte chapada (a maioria das capas): PNG, sem perda nenhuma (e em geral menor que o JPEG).
 * Foto/textura (PNG ficaria enorme): JPEG q97 4:4:4. Ver scripts/auditoria-qualidade.ts.
 */
export async function resampleForPrint(
  original: Uint8Array,
  size: Size,
): Promise<Uint8Array> {
  const pixels = await sharp(original, { limitInputPixels: 400_000_000 })
    .rotate()
    .resize(size.width, size.height, { fit: "fill", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = () =>
    sharp(pixels.data, {
      raw: {
        width: pixels.info.width,
        height: pixels.info.height,
        channels: pixels.info.channels,
      },
    });
  const jpeg = await raw()
    .jpeg({ quality: PRINT_JPEG_QUALITY, chromaSubsampling: "4:4:4" })
    .toBuffer();
  const png = await raw().png({ compressionLevel: 9 }).toBuffer();
  return new Uint8Array(
    png.length <= jpeg.length * LOSSLESS_MAX_RATIO ? png : jpeg,
  );
}

export async function loadPrintImages(
  storeId: string,
  uses: readonly ImageUse[],
): Promise<PdfAssets["images"]> {
  const sources = await imageSources(storeId, uses);
  const images: PdfAssets["images"] = {};
  for (const [id, size] of targetSizes(uses)) {
    const key = sources.get(id)?.originalKey;
    if (!key)
      throw new MissingImageError(
        `imagem ${id} não existe mais (apagada após a entrega ou pela vendedora)`,
      );
    images[id] = await resampleForPrint(await getObjectBytes(key), size);
  }
  return images;
}

/** Arquivo de cada fonte usada nas caixas de texto. */
export async function loadFontBytes(
  storeId: string,
  designs: readonly CoverDesign[],
): Promise<Record<string, Uint8Array>> {
  const wanted = new Set(
    designs.flatMap((d) => d.textBoxes.map((t) => t.fontId)),
  );
  if (wanted.size === 0) return {};
  const refs = await getSystemDb().transaction((tx) =>
    loadStoreFonts(tx, storeId),
  );
  const out: Record<string, Uint8Array> = {};
  const cache = new Map<string, Uint8Array>();
  for (const fontId of wanted) {
    const ref = refs.get(fontId);
    if (!ref)
      throw new Error(`fonte ${fontId} não encontrada para a loja ${storeId}`);
    let bytes = cache.get(ref.fileKey);
    if (!bytes) {
      bytes = await getObjectBytes(ref.fileKey);
      cache.set(ref.fileKey, bytes);
    }
    out[fontId] = bytes;
  }
  return out;
}
