// Upload de capas pela vendedora: lotes, criação de capas com URL assinada, confirmação e .zip multipart.
import "server-only";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { schema, type Tx, withStore } from "@capaki/db";
import { refreshBatch } from "@capaki/db/catalog";
import {
  extForContentType,
  MAX_ART_BYTES,
  MAX_ZIP_BYTES,
} from "@capaki/db/upload-rules";
import { enqueue } from "@capaki/queue";
import { bucket, keys, s3, s3Presigner, signedPutUrl } from "@capaki/storage";
import { and, eq, inArray } from "drizzle-orm";
import type { z } from "zod";
import { HttpError } from "./http";
import type {
  BatchStatusResponse,
  CompleteArtsResponse,
  CreateArtResult,
  createArtsBody,
  createBatchBody,
  finishBatchBody,
  SignZipResponse,
  signZipBody,
} from "./schemas";

const { coverArts, coverArtThemes, importBatches, themes } = schema;

/** Tamanho do objeto no armazenamento, ou null se não existe. */
export async function objectSize(key: string): Promise<number | null> {
  try {
    const head = await s3().send(
      new HeadObjectCommand({ Bucket: bucket(), Key: key }),
    );
    return head.ContentLength ?? 0;
  } catch {
    return null;
  }
}

async function validThemeIds(tx: Tx, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .select({ id: themes.id })
    .from(themes)
    .where(inArray(themes.id, ids));
  return rows.map((r) => r.id);
}

async function getBatch(tx: Tx, batchId: string) {
  const [batch] = await tx
    .select()
    .from(importBatches)
    .where(eq(importBatches.id, batchId));
  if (!batch) throw new HttpError(404, "not_found", "Envio não encontrado.");
  return batch;
}

export async function createBatch(
  storeId: string,
  body: z.output<typeof createBatchBody>,
): Promise<string> {
  return withStore(storeId, async (tx) => {
    const themeIds = await validThemeIds(tx, body.themeIds);
    const [batch] = await tx
      .insert(importBatches)
      .values({
        storeId,
        source: body.source,
        usage: body.usage,
        themeIds: themeIds.length ? themeIds : null,
      })
      .returning({ id: importBatches.id });
    if (!batch) throw new Error("lote não criado");
    return batch.id;
  });
}

/**
 * Cria (ou retoma) capas e devolve URLs de envio. Dedupe por sha256 na loja:
 * capa pronta/em processamento = "duplicate"; envio interrompido ou com falha = nova URL (retomada).
 */
export async function createArts(
  storeId: string,
  body: z.output<typeof createArtsBody>,
): Promise<CreateArtResult[]> {
  const rows = await withStore(storeId, async (tx) => {
    const batch = body.batchId ? await getBatch(tx, body.batchId) : null;
    if (batch && (batch.source !== "browser" || batch.status !== "uploading"))
      throw new HttpError(409, "batch_closed", "Este envio já foi encerrado.");
    const usage = batch?.usage ?? body.usage;
    const themeIds = batch?.themeIds ?? [];

    const shas = [...new Set(body.files.map((f) => f.sha256))];
    const existing = new Map(
      (
        await tx
          .select({
            id: coverArts.id,
            sha256: coverArts.sha256,
            status: coverArts.status,
          })
          .from(coverArts)
          .where(inArray(coverArts.sha256, shas))
      ).map((r) => [r.sha256 ?? "", r]),
    );

    const out: (
      | { clientId: string; artId: string; duplicate: true }
      | {
          clientId: string;
          artId: string;
          duplicate: false;
          key: string;
          contentType: string;
        }
    )[] = [];
    const seen = new Map<string, string>();
    for (const file of body.files) {
      const already = seen.get(file.sha256);
      if (already) {
        out.push({ clientId: file.clientId, artId: already, duplicate: true });
        continue;
      }
      const ex = existing.get(file.sha256);
      if (ex && (ex.status === "ready" || ex.status === "processing")) {
        out.push({ clientId: file.clientId, artId: ex.id, duplicate: true });
        seen.set(file.sha256, ex.id);
        continue;
      }
      const ext = extForContentType(file.contentType);
      let artId: string;
      if (ex) {
        artId = ex.id;
        await tx
          .update(coverArts)
          .set({
            status: "uploading",
            error: null,
            fileName: file.fileName,
            bytes: file.bytes,
            importBatchId: batch?.id ?? null,
            originalKey: keys.artOriginal(storeId, ex.id, ext),
          })
          .where(eq(coverArts.id, ex.id));
      } else {
        const [art] = await tx
          .insert(coverArts)
          .values({
            storeId,
            usage,
            fileName: file.fileName,
            sha256: file.sha256,
            bytes: file.bytes,
            status: "uploading",
            importBatchId: batch?.id ?? null,
          })
          .returning({ id: coverArts.id });
        if (!art) throw new Error("capa não criada");
        artId = art.id;
        await tx
          .update(coverArts)
          .set({ originalKey: keys.artOriginal(storeId, artId, ext) })
          .where(eq(coverArts.id, artId));
      }
      if (themeIds.length)
        await tx
          .insert(coverArtThemes)
          .values(
            themeIds.map((themeId) => ({
              storeId,
              coverArtId: artId,
              themeId,
            })),
          )
          .onConflictDoNothing();
      seen.set(file.sha256, artId);
      out.push({
        clientId: file.clientId,
        artId,
        duplicate: false,
        key: keys.artOriginal(storeId, artId, ext),
        contentType: file.contentType,
      });
    }
    return out;
  });

  return Promise.all(
    rows.map(async (r): Promise<CreateArtResult> => {
      if (r.duplicate)
        return { clientId: r.clientId, artId: r.artId, status: "duplicate" };
      return {
        clientId: r.clientId,
        artId: r.artId,
        status: "upload",
        uploadUrl: await signedPutUrl(r.key, r.contentType, 3600),
        headers: { "Content-Type": r.contentType },
      };
    }),
  );
}

/** O navegador terminou o PUT: confere o arquivo e manda para o worker. */
export async function completeArts(
  storeId: string,
  artIds: string[],
): Promise<CompleteArtsResponse["results"]> {
  const arts = await withStore(storeId, (tx) =>
    tx
      .select({
        id: coverArts.id,
        status: coverArts.status,
        originalKey: coverArts.originalKey,
      })
      .from(coverArts)
      .where(inArray(coverArts.id, artIds)),
  );
  const byId = new Map(arts.map((a) => [a.id, a]));
  const results: CompleteArtsResponse["results"] = [];
  const toProcess: string[] = [];
  const toFail: { id: string; error: string }[] = [];
  await Promise.all(
    artIds.map(async (artId) => {
      const art = byId.get(artId);
      if (!art) {
        results.push({ artId, ok: false, error: "Capa não encontrada." });
        return;
      }
      if (art.status !== "uploading") {
        results.push({ artId, ok: true });
        return;
      }
      const size = art.originalKey ? await objectSize(art.originalKey) : null;
      if (size === null) {
        results.push({ artId, ok: false, error: "O arquivo não chegou." });
        return;
      }
      if (size > MAX_ART_BYTES) {
        toFail.push({ id: artId, error: "Arquivo maior que 80 MB." });
        results.push({ artId, ok: false, error: "Arquivo maior que 80 MB." });
        return;
      }
      toProcess.push(artId);
      results.push({ artId, ok: true });
    }),
  );
  await withStore(storeId, async (tx) => {
    if (toProcess.length)
      await tx
        .update(coverArts)
        .set({ status: "processing" })
        .where(
          and(
            inArray(coverArts.id, toProcess),
            eq(coverArts.status, "uploading"),
          ),
        );
    for (const f of toFail)
      await tx
        .update(coverArts)
        .set({ status: "failed", error: f.error })
        .where(eq(coverArts.id, f.id));
  });
  for (const coverArtId of toProcess)
    await enqueue("cover-art.process", { storeId, coverArtId });
  return results;
}

/**
 * O navegador terminou o lote. Capas que ficaram sem arquivo viram falha; arquivos ignorados no
 * navegador entram no relatório. Se o worker já processou tudo, o relatório fecha aqui mesmo.
 */
export async function finishBatch(
  storeId: string,
  batchId: string,
  body: z.output<typeof finishBatchBody>,
): Promise<void> {
  await withStore(storeId, async (tx) => {
    const batch = await getBatch(tx, batchId);
    if (batch.source !== "browser" || batch.status !== "uploading") return;
    await tx
      .update(coverArts)
      .set({
        status: "failed",
        error: "O envio foi interrompido antes de terminar. Envie de novo.",
      })
      .where(
        and(
          eq(coverArts.importBatchId, batchId),
          eq(coverArts.status, "uploading"),
        ),
      );
    await tx
      .update(importBatches)
      .set({ status: "processing", report: { skipped: body.skipped } })
      .where(eq(importBatches.id, batchId));
    await refreshBatch(tx, storeId, batchId);
  });
}

export async function batchStatus(
  storeId: string,
  batchId: string,
): Promise<BatchStatusResponse> {
  return withStore(storeId, async (tx) => {
    const b = await getBatch(tx, batchId);
    return {
      id: b.id,
      source: b.source,
      usage: b.usage,
      status: b.status,
      total: b.total,
      processed: b.processed,
      failed: b.failed,
      report: b.report,
    };
  });
}

// ── .zip inteiro (celular): multipart assinado para o Uppy ───────────────────

/** Assina uma operação S3 pedida pelo @uppy/aws-s3. A chave é sempre a do lote (nunca a do cliente). */
export async function signZipRequest(
  storeId: string,
  body: z.output<typeof signZipBody>,
): Promise<SignZipResponse> {
  const zipKey = keys.importZip(storeId, body.batchId);
  const batch = await withStore(storeId, (tx) => getBatch(tx, body.batchId));
  if (batch.source !== "server_zip" || batch.status !== "uploading")
    throw new HttpError(409, "batch_closed", "Este envio já foi encerrado.");
  if (body.bytes && body.bytes > MAX_ZIP_BYTES)
    throw new HttpError(413, "too_large", "Pacote maior que 4 GB.");

  const { method, uploadId, partNumber } = body.request;
  const Bucket = bucket();
  const Key = zipKey;
  const opts = { expiresIn: 3600 };
  const isCreate = method === "POST" && !uploadId;
  const isSimplePut = method === "PUT" && !uploadId;
  if (!isCreate && !isSimplePut && body.request.key !== zipKey)
    throw new HttpError(403, "forbidden", "Chave inválida.");

  if (isCreate || isSimplePut) {
    if (batch.zipKey !== zipKey)
      await withStore(storeId, (tx) =>
        tx
          .update(importBatches)
          .set({ zipKey })
          .where(eq(importBatches.id, batch.id)),
      );
    const url = isCreate
      ? await getSignedUrl(
          s3Presigner(),
          new CreateMultipartUploadCommand({ Bucket, Key }),
          opts,
        )
      : await getSignedUrl(
          s3Presigner(),
          new PutObjectCommand({ Bucket, Key }),
          opts,
        );
    return { url, key: zipKey };
  }
  if (!uploadId) throw new HttpError(400, "invalid_input", "uploadId ausente.");
  switch (method) {
    case "PUT":
      if (!partNumber)
        throw new HttpError(400, "invalid_input", "partNumber ausente.");
      return {
        url: await getSignedUrl(
          s3Presigner(),
          new UploadPartCommand({
            Bucket,
            Key,
            UploadId: uploadId,
            PartNumber: partNumber,
          }),
          opts,
        ),
      };
    case "GET":
      return {
        url: await getSignedUrl(
          s3Presigner(),
          new ListPartsCommand({ Bucket, Key, UploadId: uploadId }),
          opts,
        ),
      };
    case "POST":
      return {
        url: await getSignedUrl(
          s3Presigner(),
          new CompleteMultipartUploadCommand({
            Bucket,
            Key,
            UploadId: uploadId,
          }),
          opts,
        ),
      };
    case "DELETE":
      return {
        url: await getSignedUrl(
          s3Presigner(),
          new AbortMultipartUploadCommand({ Bucket, Key, UploadId: uploadId }),
          opts,
        ),
      };
  }
}

/** O .zip terminou de subir: confere e manda descompactar no worker. */
export async function completeZip(
  storeId: string,
  batchId: string,
): Promise<void> {
  const batch = await withStore(storeId, (tx) => getBatch(tx, batchId));
  if (batch.source !== "server_zip")
    throw new HttpError(409, "batch_closed", "Este envio não é de .zip.");
  if (batch.status !== "uploading") return;
  const zipKey = keys.importZip(storeId, batchId);
  const size = await objectSize(zipKey);
  if (size === null)
    throw new HttpError(409, "missing", "O pacote não chegou. Envie de novo.");
  if (size > MAX_ZIP_BYTES)
    throw new HttpError(413, "too_large", "Pacote maior que 4 GB.");
  await withStore(storeId, (tx) =>
    tx
      .update(importBatches)
      .set({ status: "processing", zipKey })
      .where(
        and(
          eq(importBatches.id, batchId),
          eq(importBatches.status, "uploading"),
        ),
      ),
  );
  await enqueue("import.zip", { storeId, importBatchId: batchId });
}
