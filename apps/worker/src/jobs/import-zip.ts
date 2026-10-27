// import.zip: o .zip enviado inteiro (celular) → capas. Baixa para um arquivo temporário (disco, não RAM),
// lê o diretório central com zip.js e processa uma entrada por vez.
import { createWriteStream, openAsBlob } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import { getSystemDb, schema } from "@capaki/db";
import type { ImportReport } from "@capaki/db/art-dpi";
import { finalizeBatch, refreshBatch, syncDesigns } from "@capaki/db/catalog";
import {
  classifyZipEntry,
  extForContentType,
  MAX_ZIP_ENTRIES,
} from "@capaki/db/upload-rules";
import {
  deleteObject,
  getObjectStream,
  keys,
  putObject,
} from "@capaki/storage";
import {
  BlobReader,
  configure,
  type Entry,
  Uint8ArrayWriter,
  ZipReader,
} from "@zip.js/zip.js";
import { and, eq } from "drizzle-orm";
import { defineJob } from "../define";
import { processCoverArt, sha256Hex } from "./cover-art";

const { coverArts, coverArtThemes, importBatches } = schema;

configure({ useWebWorkers: false });

/** A cada N capas: recria os modelos e atualiza o progresso visível. */
const PROGRESS_EVERY = 10;

type Skipped = ImportReport["skipped"];

async function failBatch(storeId: string, batchId: string, message: string) {
  await getSystemDb()
    .update(importBatches)
    .set({ status: "failed", report: { error: message } })
    .where(
      and(eq(importBatches.id, batchId), eq(importBatches.storeId, storeId)),
    );
}

export async function importZip(
  storeId: string,
  batchId: string,
): Promise<void> {
  const db = getSystemDb();
  const [batch] = await db
    .select()
    .from(importBatches)
    .where(
      and(eq(importBatches.id, batchId), eq(importBatches.storeId, storeId)),
    );
  if (!batch || batch.status === "done" || batch.status === "failed") return;
  if (!batch.zipKey) {
    await failBatch(storeId, batchId, "O pacote não chegou. Envie de novo.");
    return;
  }
  await db
    .update(importBatches)
    .set({ status: "processing" })
    .where(eq(importBatches.id, batchId));

  const dir = await mkdtemp(join(tmpdir(), "capaki-zip-"));
  const zipPath = join(dir, "pacote.zip");
  let reader: ZipReader<Blob> | undefined;
  try {
    const stream = await getObjectStream(batch.zipKey);
    await pipeline(
      Readable.fromWeb(stream as NodeWebStream<Uint8Array>),
      createWriteStream(zipPath),
    );

    let entries: Entry[];
    try {
      reader = new ZipReader(new BlobReader(await openAsBlob(zipPath)));
      entries = await reader.getEntries();
    } catch {
      await failBatch(
        storeId,
        batchId,
        "Não conseguimos abrir este .zip. Ele pode estar corrompido ou incompleto.",
      );
      return;
    }

    const skipped: Skipped = [];
    const work: { entry: Entry; fileName: string; contentType: string }[] = [];
    for (const entry of entries) {
      const v = classifyZipEntry(
        entry.filename,
        entry.uncompressedSize,
        entry.directory,
      );
      if (v.kind === "skip")
        skipped.push({ fileName: v.fileName, reason: v.reason });
      else if (v.kind === "art")
        work.push({ entry, fileName: v.fileName, contentType: v.contentType });
    }
    if (work.length > MAX_ZIP_ENTRIES) {
      await failBatch(
        storeId,
        batchId,
        `Pacote com ${work.length} arquivos. Envie no máximo ${MAX_ZIP_ENTRIES} por vez.`,
      );
      return;
    }
    // Total previsto já no início, para a barra de progresso.
    await db
      .update(importBatches)
      .set({ total: work.length, report: { skipped } })
      .where(eq(importBatches.id, batchId));

    let done = 0;
    for (const item of work) {
      const { entry } = item;
      if (entry.directory) continue;
      let bytes: Uint8Array;
      try {
        bytes = await entry.getData(new Uint8ArrayWriter());
      } catch {
        skipped.push({
          fileName: item.fileName,
          reason: "Não foi possível extrair do .zip",
        });
        continue;
      }
      const sha256 = sha256Hex(bytes);
      // Uma tentativa anterior que falhou não bloqueia o reenvio do mesmo arquivo.
      await db
        .delete(coverArts)
        .where(
          and(
            eq(coverArts.storeId, storeId),
            eq(coverArts.sha256, sha256),
            eq(coverArts.status, "failed"),
          ),
        );
      const [art] = await db
        .insert(coverArts)
        .values({
          storeId,
          usage: batch.usage,
          fileName: item.fileName,
          sha256,
          bytes: bytes.length,
          status: "processing",
          importBatchId: batchId,
        })
        .onConflictDoNothing()
        .returning();
      if (!art) {
        skipped.push({
          fileName: item.fileName,
          reason: "Já estava na sua biblioteca",
        });
        continue;
      }
      const originalKey = keys.artOriginal(
        storeId,
        art.id,
        extForContentType(item.contentType),
      );
      await putObject(originalKey, bytes, item.contentType);
      await db
        .update(coverArts)
        .set({ originalKey })
        .where(eq(coverArts.id, art.id));
      if (batch.themeIds?.length)
        await db.insert(coverArtThemes).values(
          batch.themeIds.map((themeId) => ({
            storeId,
            coverArtId: art.id,
            themeId,
          })),
        );
      await processCoverArt(storeId, art.id, {
        bytes,
        finalizeBatch: false,
        syncDesigns: false,
      });
      done++;
      if (done % PROGRESS_EVERY === 0) {
        await syncDesigns(db, storeId);
        await refreshBatch(db, storeId, batchId, { finalize: false });
      }
    }

    await syncDesigns(db, storeId);
    await db
      .update(importBatches)
      .set({ report: { skipped } })
      .where(eq(importBatches.id, batchId));
    await refreshBatch(db, storeId, batchId, { finalize: false });
    await finalizeBatch(db, storeId, batchId);
    // O pacote já virou capas: não precisa ocupar espaço.
    await deleteObject(batch.zipKey).catch(() => {});
  } finally {
    await reader?.close().catch(() => {});
    await rm(dir, { recursive: true, force: true });
  }
}

export const importZipJob = defineJob({
  name: "import.zip",
  concurrency: 1,
  async handler({ storeId, importBatchId }) {
    await importZip(storeId, importBatchId);
  },
});
