// Núcleo do catálogo de capas, compartilhado entre o web (Next) e o worker. Sem dependências do Next.
// Dono: módulo "capas e upload".
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { buildImportReport, type DpiSize, type ImportReport } from "./art-dpi";
import type { Db, Tx } from "./client";
import { coverArts, importBatches, productSizes, products } from "./schema";

/** Conexão de sistema (worker) ou transação de loja (`withStore`). */
export type DbOrTx = Db | Tx;

/** Tamanhos ativos de produtos ativos da loja, no formato usado pelos cálculos de DPI. */
export async function listDpiSizes(
  db: DbOrTx,
  storeId: string,
): Promise<DpiSize[]> {
  const rows = await db
    .select({
      sizeId: productSizes.id,
      sizeLabel: productSizes.label,
      productId: products.id,
      productName: products.name,
      printSpec: productSizes.printSpec,
    })
    .from(productSizes)
    .innerJoin(products, eq(products.id, productSizes.productId))
    .where(
      and(
        eq(productSizes.storeId, storeId),
        eq(productSizes.active, true),
        eq(products.active, true),
      ),
    )
    .orderBy(asc(products.position), asc(productSizes.position));
  return rows;
}

// ── Lote de importação ───────────────────────────────────────────────────────

/** Recalcula o progresso pelo estado das capas (idempotente, resiste a retries) e fecha se tudo terminou. */
export async function refreshBatch(
  db: DbOrTx,
  storeId: string,
  batchId: string,
  { finalize = true }: { finalize?: boolean } = {},
): Promise<void> {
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
    await finalizeBatch(db, storeId, batchId);
}

/** Monta o relatório final (DPI baixo por tamanho, falhas, ignoradas) e marca o lote como concluído. */
export async function finalizeBatch(
  db: DbOrTx,
  storeId: string,
  batchId: string,
): Promise<ImportReport | null> {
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
      qualityNotes: coverArts.qualityNotes,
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
