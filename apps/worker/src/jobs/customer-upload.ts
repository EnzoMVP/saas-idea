// customer-upload.process: imagem da cliente ("faça você mesmo") → original sRGB normalizado + web.webp.
// HEIC vira JPEG (o PDF de impressão e o navegador não leem HEIC).
// Envelope em imagem: só gera o web.webp (3D) e mede os pixels; o original fica como a cliente enviou,
// porque a vendedora baixa o arquivo dela (§4.3). PDFs nem passam por aqui.
import { getSystemDb, schema } from "@capaki/db";
import { CUSTOMER_FILE_RULES } from "@capaki/db/upload-rules";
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
    if (bytes.length > CUSTOMER_FILE_RULES[upload.kind].maxBytes)
      throw new UserFacingError("Arquivo grande demais.");
    const normalized = await normalizeOriginal(bytes, CUSTOMER_MAX_PIXELS);
    const keepOriginal = upload.kind !== "cover";
    const originalKey = keepOriginal
      ? upload.originalKey
      : keys.customerUploadOriginal(storeId, uploadId, normalized.ext);
    if (
      !keepOriginal &&
      (normalized.reencoded || originalKey !== upload.originalKey)
    )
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
