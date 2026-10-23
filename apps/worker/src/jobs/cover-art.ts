// cover-art.process: original no armazenamento → sRGB 8 bits normalizado + web.webp + thumb.webp → modelos.
// Também exporta o processamento "em linha" e o fechamento de lote, usados pelo import.zip.
import { createHash } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { buildImportReport, type ImportReport } from "@capaki/db/art-dpi";
import { listDpiSizes, syncDesigns } from "@capaki/db/catalog";
import { MAX_ART_BYTES } from "@capaki/db/upload-rules";
import { deleteObject, getObjectBytes, keys, putObject } from "@capaki/storage";
import { and, eq, inArray, sql } from "drizzle-orm";
import { defineJob } from "../define";
import {
  detectFormat,
  errorMessage,
  normalizeOriginal,
  rasterizePdf,
  THUMB_MAX_SIDE,
  UserFacingError,
  WEB_MAX_SIDE,
  webVariant,
} from "../lib/images";

const { coverArts, coverArtThemes, importBatches } = schema;
type CoverArt = typeof coverArts.$inferSelect;

export const sha256Hex = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

/** Grava original normalizado + versões web e marca a capa como pronta. */
async function storeProcessed(art: CoverArt, bytes: Uint8Array): Promise<void> {
  const normalized = await normalizeOriginal(bytes);
  const originalKey = keys.artOriginal(art.storeId, art.id, normalized.ext);
  if (normalized.reencoded || originalKey !== art.originalKey)
    await putObject(originalKey, normalized.data, normalized.contentType);
  const [web, thumb] = [
    await webVariant(normalized.data, WEB_MAX_SIDE),
    await webVariant(normalized.data, THUMB_MAX_SIDE, 78),
  ];
  const webKey = keys.artWeb(art.storeId, art.id);
  const thumbKey = keys.artThumb(art.storeId, art.id);
  await putObject(webKey, web, "image/webp");
  await putObject(thumbKey, thumb, "image/webp");
  await getSystemDb()
    .update(coverArts)
    .set({
      status: "ready",
      error: null,
      originalKey,
      bytes: normalized.data.length,
      pixelWidth: normalized.width,
      pixelHeight: normalized.height,
      webKey,
      thumbKey,
    })
    .where(eq(coverArts.id, art.id));
  if (art.originalKey && art.originalKey !== originalKey)
    await deleteObject(art.originalKey).catch(() => {});
}

/**
 * PDF: cada página vira uma capa (300 DPI). A página 1 fica nesta capa; as demais viram capas novas
 * do mesmo lote, com os mesmos temas e disponibilidade.
 */
async function processPdf(art: CoverArt, pdf: Uint8Array): Promise<void> {
  const db = getSystemDb();
  const themeRows = await db
    .select({ themeId: coverArtThemes.themeId })
    .from(coverArtThemes)
    .where(eq(coverArtThemes.coverArtId, art.id));
  const baseName = art.fileName.replace(/\.pdf$/i, "");
  await rasterizePdf(pdf, async (png, page) => {
    if (page === 1) {
      await db
        .update(coverArts)
        .set({ sha256: art.sha256, fileName: `${baseName} (pág. 1).png` })
        .where(eq(coverArts.id, art.id));
      await storeProcessed({ ...art, originalKey: art.originalKey }, png);
      return;
    }
    const [pageArt] = await db
      .insert(coverArts)
      .values({
        storeId: art.storeId,
        usage: art.usage,
        fileName: `${baseName} (pág. ${page}).png`,
        sha256: sha256Hex(png),
        status: "processing",
        productIds: art.productIds,
        importBatchId: art.importBatchId,
      })
      .onConflictDoNothing()
      .returning();
    if (!pageArt) return; // página idêntica já está na biblioteca
    if (themeRows.length > 0)
      await db.insert(coverArtThemes).values(
        themeRows.map((t) => ({
          storeId: art.storeId,
          coverArtId: pageArt.id,
          themeId: t.themeId,
        })),
      );
    try {
      await storeProcessed(pageArt, png);
    } catch (err) {
      await markFailed(pageArt.id, err);
    }
  });
}

async function markFailed(artId: string, err: unknown) {
  await getSystemDb()
    .update(coverArts)
    .set({ status: "failed", error: errorMessage(err) })
    .where(eq(coverArts.id, artId));
}

export interface ProcessOptions {
  /** Bytes do original já em memória (import.zip), evita baixar de novo. */
  bytes?: Uint8Array;
  /** Atualiza o progresso do lote e fecha o relatório quando tudo terminou. Padrão: true. */
  finalizeBatch?: boolean;
  /** Recria os modelos prontos ao terminar. Padrão: true. */
  syncDesigns?: boolean;
}

/** Processa uma capa. Erros do arquivo viram `status = failed` com mensagem; erros de infraestrutura propagam. */
export async function processCoverArt(
  storeId: string,
  coverArtId: string,
  opts: ProcessOptions = {},
): Promise<"ready" | "failed" | "skipped"> {
  const db = getSystemDb();
  const [art] = await db
    .select()
    .from(coverArts)
    .where(and(eq(coverArts.id, coverArtId), eq(coverArts.storeId, storeId)));
  if (!art || art.status === "ready") return "skipped";

  let result: "ready" | "failed" = "ready";
  try {
    if (!art.originalKey)
      throw new UserFacingError("O arquivo não chegou. Envie de novo.");
    const bytes = opts.bytes ?? (await readOriginal(art.originalKey));
    if (bytes.length > MAX_ART_BYTES)
      throw new UserFacingError("Arquivo maior que 80 MB.");
    if (detectFormat(bytes) === "pdf") await processPdf(art, bytes);
    else await storeProcessed(art, bytes);
  } catch (err) {
    if (!(err instanceof UserFacingError)) {
      console.error(`[cover-art] ${coverArtId}`, err);
      // Erro de leitura do arquivo (sharp) também vira falha definitiva; S3/banco fora do ar propaga (retry).
      if (isInfraError(err)) throw err;
    }
    await markFailed(art.id, err);
    result = "failed";
  }

  if (opts.syncDesigns !== false) await syncDesigns(db, storeId);
  if (art.importBatchId && opts.finalizeBatch !== false)
    await refreshBatch(storeId, art.importBatchId);
  return result;
}

/** Baixa um original; objeto inexistente = envio que não terminou (falha definitiva, sem retry). */
export async function readOriginal(key: string): Promise<Uint8Array> {
  try {
    return await getObjectBytes(key);
  } catch (err) {
    if ((err as { name?: string }).name === "NoSuchKey")
      throw new UserFacingError("O arquivo não chegou. Envie de novo.");
    throw err;
  }
}

function isInfraError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const name = (err as { name?: string }).name ?? "";
  const code = (err as { code?: string }).code ?? "";
  return (
    /ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND/.test(code) ||
    /ServiceUnavailable|SlowDown|InternalError|TimeoutError/.test(name) ||
    /^(08|53|57)/.test(code) // Postgres: conexão, recursos, desligando
  );
}

// ── Lote de importação ───────────────────────────────────────────────────────

/** Recalcula o progresso pelo estado das capas (idempotente, resiste a retries) e fecha se tudo terminou. */
export async function refreshBatch(
  storeId: string,
  batchId: string,
  { finalize = true }: { finalize?: boolean } = {},
): Promise<void> {
  const db = getSystemDb();
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      ready: sql<number>`count(*) filter (where ${coverArts.status} = 'ready')::int`,
      failed: sql<number>`count(*) filter (where ${coverArts.status} = 'failed')::int`,
    })
    .from(coverArts)
    .where(
      and(eq(coverArts.storeId, storeId), eq(coverArts.importBatchId, batchId)),
    );
  if (!counts) return;
  const [batch] = await db
    .update(importBatches)
    .set({
      total: counts.total,
      processed: counts.ready,
      failed: counts.failed,
    })
    .where(
      and(eq(importBatches.id, batchId), eq(importBatches.storeId, storeId)),
    )
    .returning();
  if (
    finalize &&
    batch?.status === "processing" &&
    counts.ready + counts.failed >= counts.total
  )
    await finalizeBatch(storeId, batchId);
}

/** Monta o relatório final (DPI baixo por tamanho, falhas, ignoradas) e marca o lote como concluído. */
export async function finalizeBatch(
  storeId: string,
  batchId: string,
): Promise<ImportReport | null> {
  const db = getSystemDb();
  const [batch] = await db
    .select()
    .from(importBatches)
    .where(
      and(eq(importBatches.id, batchId), eq(importBatches.storeId, storeId)),
    );
  if (!batch || batch.status === "done") return null;
  const arts = await db
    .select({
      id: coverArts.id,
      fileName: coverArts.fileName,
      status: coverArts.status,
      error: coverArts.error,
      pixelWidth: coverArts.pixelWidth,
      pixelHeight: coverArts.pixelHeight,
      productIds: coverArts.productIds,
    })
    .from(coverArts)
    .where(
      and(eq(coverArts.storeId, storeId), eq(coverArts.importBatchId, batchId)),
    )
    .orderBy(coverArts.createdAt);
  const previous = (batch.report ?? {}) as Partial<ImportReport>;
  // Contracapas não aparecem nos tamanhos por produto via productIds, mas o DPI é o mesmo cálculo.
  const report = buildImportReport(
    arts,
    await listDpiSizes(db, storeId),
    previous.skipped ?? [],
  );
  await db
    .update(importBatches)
    .set({
      status: "done",
      report,
      total: report.total,
      processed: report.ready,
      failed: report.failed.length,
    })
    .where(
      and(
        eq(importBatches.id, batchId),
        inArray(importBatches.status, ["uploading", "processing"]),
      ),
    );
  return report;
}

export const coverArtJob = defineJob({
  name: "cover-art.process",
  concurrency: 2,
  async handler({ storeId, coverArtId }) {
    await processCoverArt(storeId, coverArtId);
  },
});
