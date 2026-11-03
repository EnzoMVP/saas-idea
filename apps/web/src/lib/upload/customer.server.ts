// Imagem da cliente ("faça você mesmo"): rota pública, sem login. Ver README.md desta pasta.
import "server-only";
import { getSystemDb, schema, withStore } from "@capaki/db";
import {
  CUSTOMER_FILE_RULES,
  customerContentType,
  extForContentType,
  formatBytes,
  isPdfType,
} from "@capaki/db/upload-rules";
import { enqueue } from "@capaki/queue";
import { keys, signedPutUrl } from "@capaki/storage";
import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { mediaUrl } from "@/lib/media";
import { objectSize } from "./arts.server";
import { HttpError } from "./http";
import { RateLimiter } from "./rate-limit";
import type {
  CreateCustomerUploadResponse,
  CustomerUploadStatusResponse,
  createCustomerUploadBody,
} from "./schemas";

const { customerUploads, stores } = schema;

/** Rascunho abandonado é apagado em 7 dias (§7); ao virar pedido, a regra passa a ser a do pedido. */
export const CUSTOMER_UPLOAD_TTL_DAYS = 7;

// 20 imagens a cada 10 minutos por IP é folgado para quem está montando um carrinho.
const limiter = new RateLimiter(20, 10 * 60_000);

export async function createCustomerUpload(
  body: z.output<typeof createCustomerUploadBody>,
  ip: string,
): Promise<CreateCustomerUploadResponse> {
  if (!limiter.hit(ip))
    throw new HttpError(
      429,
      "rate_limited",
      "Muitas imagens em pouco tempo. Espere alguns minutos e tente de novo.",
    );
  const rule = CUSTOMER_FILE_RULES[body.target];
  const contentType = customerContentType(
    body.target,
    body.fileName,
    body.contentType,
  );
  if (!contentType)
    throw new HttpError(415, "unsupported", UNSUPPORTED[body.target]);
  if (body.bytes > rule.maxBytes)
    throw new HttpError(
      413,
      "too_large",
      `Arquivo maior que ${formatBytes(rule.maxBytes)}.`,
    );

  // Resolver a loja pela vitrine pública: conexão de sistema, só o id.
  const [store] = await getSystemDb()
    .select({ id: stores.id })
    .from(stores)
    .where(
      and(
        eq(stores.slug, body.storeSlug),
        eq(stores.status, "active"),
        isNull(stores.closedAt),
      ),
    );
  if (!store)
    throw new HttpError(404, "store_unavailable", "Loja não encontrada.");

  const id = crypto.randomUUID();
  const key = keys.customerUploadOriginal(
    store.id,
    id,
    extForContentType(contentType),
  );
  const expiresAt = new Date(
    Date.now() + CUSTOMER_UPLOAD_TTL_DAYS * 86_400_000,
  );
  await withStore(store.id, (tx) =>
    tx.insert(customerUploads).values({
      id,
      storeId: store.id,
      kind: body.target,
      fileName: body.fileName,
      contentType,
      bytes: body.bytes,
      originalKey: key,
      rightsConfirmed: true,
      status: "uploading",
      expiresAt,
    }),
  );
  return {
    uploadId: id,
    uploadUrl: await signedPutUrl(key, contentType, 900),
    headers: { "Content-Type": contentType },
    expiresAt: expiresAt.toISOString(),
  };
}

const UNSUPPORTED = {
  cover: "Use uma foto JPG, PNG ou HEIC (do iPhone).",
  interior: "Envie o miolo em PDF.",
  envelope: "Use uma imagem JPG, PNG ou HEIC, ou um PDF.",
} as const;

/** O id (uuid aleatório) é o segredo: quem o tem é quem fez o upload. */
async function findUpload(uploadId: string) {
  const [row] = await getSystemDb()
    .select()
    .from(customerUploads)
    .where(eq(customerUploads.id, uploadId));
  if (!row) throw new HttpError(404, "not_found", "Imagem não encontrada.");
  return row;
}

export async function completeCustomerUpload(
  uploadId: string,
): Promise<CustomerUploadStatusResponse> {
  const row = await findUpload(uploadId);
  if (row.status === "uploading") {
    const size = await objectSize(row.originalKey);
    if (size === null)
      throw new HttpError(
        409,
        "missing",
        "A imagem não chegou. Envie de novo.",
      );
    const maxBytes = CUSTOMER_FILE_RULES[row.kind].maxBytes;
    if (size > maxBytes) {
      await withStore(row.storeId, (tx) =>
        tx
          .update(customerUploads)
          .set({ status: "failed" })
          .where(eq(customerUploads.id, uploadId)),
      );
      throw new HttpError(
        413,
        "too_large",
        `Arquivo maior que ${formatBytes(maxBytes)}.`,
      );
    }
    // PDF (miolo ou envelope) não é processado: segue como enviado para a vendedora (§4.3).
    if (isPdfType(row.contentType)) {
      await withStore(row.storeId, (tx) =>
        tx
          .update(customerUploads)
          .set({ status: "ready", bytes: size })
          .where(
            and(
              eq(customerUploads.id, uploadId),
              eq(customerUploads.status, "uploading"),
            ),
          ),
      );
      return toStatus({ ...row, status: "ready", bytes: size });
    }
    await withStore(row.storeId, (tx) =>
      tx
        .update(customerUploads)
        .set({ status: "processing" })
        .where(
          and(
            eq(customerUploads.id, uploadId),
            eq(customerUploads.status, "uploading"),
          ),
        ),
    );
    await enqueue("customer-upload.process", {
      storeId: row.storeId,
      uploadId,
    });
    return toStatus({ ...row, status: "processing" });
  }
  return toStatus(row);
}

export async function customerUploadStatus(
  uploadId: string,
): Promise<CustomerUploadStatusResponse> {
  return toStatus(await findUpload(uploadId));
}

function toStatus(
  row: typeof customerUploads.$inferSelect,
): CustomerUploadStatusResponse {
  const ready = row.status === "ready" && row.pixelWidth && row.pixelHeight;
  return {
    uploadId: row.id,
    kind: row.kind,
    fileName: row.fileName,
    contentType: row.contentType,
    status: row.status,
    url: ready ? mediaUrl(row.webKey) : null,
    pixelSize: ready
      ? { width: row.pixelWidth ?? 0, height: row.pixelHeight ?? 0 }
      : null,
    error:
      row.status === "failed"
        ? row.kind === "cover"
          ? "Não conseguimos usar esta imagem. Tente outra foto (JPG ou PNG)."
          : "Não conseguimos usar este arquivo. Tente outro (JPG, PNG ou PDF)."
        : null,
  };
}
