// customer-upload.process: imagem da cliente ("faça você mesmo") → original sRGB normalizado + web.webp.
// HEIC vira JPEG (o PDF de impressão e o navegador não leem HEIC).
import { getSystemDb, schema } from "@capaki/db";
import { MAX_CUSTOMER_BYTES } from "@capaki/db/upload-rules";
import { deleteObject, keys, putObject } from "@capaki/storage";
import { and, eq } from "drizzle-orm";
import { defineJob } from "../define";
import {
  CUSTOMER_WEB_MAX_SIDE,
  normalizeOriginal,
  UserFacingError,
  webVariant,
} from "../lib/images";
import { readOriginal } from "./cover-art";

const { customerUploads } = schema;

/** Megapixels máximos para foto de celular (48 MP com folga). */
const CUSTOMER_MAX_PIXELS = 80_000_000;

export async function processCustomerUpload(
  storeId: string,
  uploadId: string,
): Promise<"ready" | "failed" | "skipped"> {
  const db = getSystemDb();
  const [upload] = await db
    .select()
    .from(customerUploads)
    .where(
      and(
        eq(customerUploads.id, uploadId),
        eq(customerUploads.storeId, storeId),
      ),
    );
  if (!upload || upload.status === "ready") return "skipped";

  try {
    const bytes = await readOriginal(upload.originalKey);
    if (bytes.length > MAX_CUSTOMER_BYTES)
      throw new UserFacingError("Imagem maior que 25 MB.");
    const normalized = await normalizeOriginal(bytes, CUSTOMER_MAX_PIXELS);
    const originalKey = keys.customerUploadOriginal(
      storeId,
      uploadId,
      normalized.ext,
    );
    if (normalized.reencoded || originalKey !== upload.originalKey)
      await putObject(originalKey, normalized.data, normalized.contentType);
    const webKey = keys.customerUploadWeb(storeId, uploadId);
    await putObject(
      webKey,
      await webVariant(normalized.data, CUSTOMER_WEB_MAX_SIDE, 85),
      "image/webp",
    );
    await db
      .update(customerUploads)
      .set({
        status: "ready",
        originalKey,
        webKey,
        pixelWidth: normalized.width,
        pixelHeight: normalized.height,
      })
      .where(eq(customerUploads.id, uploadId));
    if (originalKey !== upload.originalKey)
      await deleteObject(upload.originalKey).catch(() => {});
    return "ready";
  } catch (err) {
    if (!(err instanceof UserFacingError))
      console.error(`[customer-upload] ${uploadId}`, err);
    await db
      .update(customerUploads)
      .set({ status: "failed" })
      .where(eq(customerUploads.id, uploadId));
    return "failed";
  }
}

export const customerUploadJob = defineJob({
  name: "customer-upload.process",
  concurrency: 2,
  async handler({ storeId, uploadId }) {
    await processCustomerUpload(storeId, uploadId);
  },
});
