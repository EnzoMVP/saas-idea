// Integração real: Postgres + armazenamento S3 locais. Só roda com o ambiente carregado:
//   cd apps/worker && node --env-file=../../.env ../../node_modules/vitest/vitest.mjs run src/jobs/assets
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getSystemDb, schema } from "@capaki/db";
import type { ImportReport } from "@capaki/db/art-dpi";
import { DEFAULT_SPEC } from "@capaki/print-engine";
import {
  deletePrefix,
  ensureBucket,
  keys,
  objectExists,
  putObject,
} from "@capaki/storage";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolvePdftoppm } from "../lib/images";
import { type FixtureSet, makeFixtures } from "../lib/images.fixtures";
import { processCoverArt, sha256Hex } from "./cover-art";
import { processCustomerUpload } from "./customer-upload";
import { importZip } from "./import-zip";

const {
  stores,
  products,
  productSizes,
  coverArts,
  designs,
  importBatches,
  customerUploads,
  themes,
  coverArtThemes,
} = schema;

const enabled = Boolean(process.env.DATABASE_URL && process.env.S3_BUCKET);

describe.skipIf(!enabled)("tarefas de capas (integração)", () => {
  const db = getSystemDb();
  const tag = `assets${Date.now()}`;
  let storeId = "";
  let fx: FixtureSet;

  beforeAll(async () => {
    await ensureBucket();
    fx = await makeFixtures(join(tmpdir(), tag), 4, false);
    const [store] = await db
      .insert(stores)
      .values({
        ownerUserId: tag,
        slug: tag,
        name: "Teste",
        whatsapp: "5511900000000",
      })
      .returning();
    if (!store) throw new Error("loja");
    storeId = store.id;
    const [product] = await db
      .insert(products)
      .values({ storeId, name: "Agenda", kind: "agenda" })
      .returning();
    if (!product) throw new Error("produto");
    await db.insert(productSizes).values({
      storeId,
      productId: product.id,
      label: "A5",
      printSpec: {
        ...DEFAULT_SPEC,
        trimWidth: 155,
        trimHeight: 215,
        coverType: "flexible",
      },
      priceCents: 100,
    });
  }, 60_000);

  afterAll(async () => {
    if (!storeId) return;
    await deletePrefix(keys.storePrefix(storeId));
    await db.delete(stores).where(eq(stores.id, storeId));
  });

  it("processa uma capa enviada sem criar modelo pronto sozinha", async () => {
    const png = await readFile(fx.loose[0] ?? "");
    const [art] = await db
      .insert(coverArts)
      .values({
        storeId,
        fileName: "capa-01.png",
        status: "processing",
        sha256: sha256Hex(png),
      })
      .returning();
    if (!art) throw new Error("capa");
    const key = keys.artOriginal(storeId, art.id, "png");
    await putObject(key, png, "image/png");
    await db
      .update(coverArts)
      .set({ originalKey: key })
      .where(eq(coverArts.id, art.id));

    expect(await processCoverArt(storeId, art.id)).toBe("ready");
    const [done] = await db
      .select()
      .from(coverArts)
      .where(eq(coverArts.id, art.id));
    expect(done).toMatchObject({
      status: "ready",
      pixelWidth: 1900,
      pixelHeight: 2600,
    });
    expect(await objectExists(keys.artWeb(storeId, art.id))).toBe(true);
    expect(await objectExists(keys.artThumb(storeId, art.id))).toBe(true);
    const ds = await db
      .select()
      .from(designs)
      .where(eq(designs.coverArtId, art.id));
    // A vendedora monta os modelos prontos no painel (spec §4.2): a capa só entra na biblioteca.
    expect(ds).toHaveLength(0);
    // Repetir não refaz nada.
    expect(await processCoverArt(storeId, art.id)).toBe("skipped");
  });

  it("arquivo corrompido vira falha com mensagem para a vendedora", async () => {
    const [art] = await db
      .insert(coverArts)
      .values({ storeId, fileName: "corrompida.png", status: "processing" })
      .returning();
    if (!art) throw new Error("capa");
    const key = keys.artOriginal(storeId, art.id, "png");
    await putObject(key, await readFile(fx.corrupt), "image/png");
    await db
      .update(coverArts)
      .set({ originalKey: key })
      .where(eq(coverArts.id, art.id));
    expect(await processCoverArt(storeId, art.id)).toBe("failed");
    const [done] = await db
      .select()
      .from(coverArts)
      .where(eq(coverArts.id, art.id));
    expect(done?.error).toMatch(/corrompid|incompleto/);
  });

  it("importa um .zip: capas, PDF, repetidas, lixo e relatório de DPI", async () => {
    const [theme] = await db
      .insert(themes)
      .values({ storeId, name: "Flores" })
      .returning();
    if (!theme) throw new Error("tema");
    const [batch] = await db
      .insert(importBatches)
      .values({ storeId, source: "server_zip", themeIds: [theme.id] })
      .returning();
    if (!batch) throw new Error("lote");
    const zipKey = keys.importZip(storeId, batch.id);
    await putObject(zipKey, await readFile(fx.zip), "application/zip");
    await db
      .update(importBatches)
      .set({ zipKey })
      .where(eq(importBatches.id, batch.id));

    await importZip(storeId, batch.id);

    const [done] = await db
      .select()
      .from(importBatches)
      .where(eq(importBatches.id, batch.id));
    expect(done?.status).toBe("done");
    const report = done?.report as ImportReport;
    const pdfOk = (await resolvePdftoppm()) !== null;
    // 4 PNG + 2 baixa resolução + 1 JPG (+ PDF: 2 páginas se houver pdftoppm, senão 1 falha). capa-01 já existia.
    const expectedReady = 3 + 2 + 1 + (pdfOk ? 2 : 0);
    expect(report.ready).toBe(expectedReady);
    expect(report.failed).toHaveLength(pdfOk ? 0 : 1);
    expect(report.skipped.map((s) => s.fileName).sort()).toEqual(
      ["capa-01.png", "copia-da-capa-01.png", "leia-me.txt"].sort(),
    );
    expect(report.lowDpi.map((l) => l.fileName).sort()).toEqual([
      "baixa-resolucao-1.png",
      "baixa-resolucao-2.png",
    ]);
    expect(report.lowDpiBySize).toEqual([
      expect.objectContaining({ name: "Agenda A5", count: 2 }),
    ]);
    // Temas do lote aplicados e o .zip apagado.
    const tagged = await db
      .select()
      .from(coverArtThemes)
      .where(eq(coverArtThemes.themeId, theme.id));
    expect(tagged.length).toBe(expectedReady + (pdfOk ? 0 : 1));
    expect(await objectExists(zipKey)).toBe(false);
  }, 180_000);

  it("processa a foto da cliente aplicando a orientação EXIF", async () => {
    const id = crypto.randomUUID();
    const key = keys.customerUploadOriginal(storeId, id, "jpg");
    await putObject(key, await readFile(fx.customerJpeg), "image/jpeg");
    await db.insert(customerUploads).values({
      id,
      storeId,
      originalKey: key,
      rightsConfirmed: true,
      status: "processing",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    expect(await processCustomerUpload(storeId, id)).toBe("ready");
    const [row] = await db
      .select()
      .from(customerUploads)
      .where(eq(customerUploads.id, id));
    expect(row).toMatchObject({
      status: "ready",
      pixelWidth: 4032,
      pixelHeight: 3024,
    });
    expect(row?.webKey && (await objectExists(row.webKey))).toBe(true);
  }, 60_000);
});
