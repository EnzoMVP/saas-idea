"use client";
// Envio da imagem da cliente ("faça você mesmo") direto para o armazenamento (rotas /api/uploads/customer):
//   POST /api/uploads/customer → {uploadId, uploadUrl, headers}
//   PUT uploadUrl com exatamente esses cabeçalhos (corpo = arquivo)
//   POST /api/uploads/customer/{id}/complete
//   GET  /api/uploads/customer/{id} → {status, url, pixelSize} (consultado até status = "ready")
import {
  CUSTOMER_CONTENT_TYPES,
  MAX_CUSTOMER_BYTES,
} from "@capaki/db/upload-rules";
import type { ImageRef } from "@/components/editor/contract";
import type {
  ApiError,
  CreateCustomerUploadResponse,
  CustomerUploadStatusResponse,
} from "@/lib/upload/schemas";

export const MAX_UPLOAD_BYTES = MAX_CUSTOMER_BYTES;
const ACCEPTED_EXT = /\.(jpe?g|png|heic|heif)$/i;

export class UploadError extends Error {}

const isAcceptedType = (type: string) =>
  (CUSTOMER_CONTENT_TYPES as readonly string[]).includes(type);

export function validateUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (!isAcceptedType(file.type) && !ACCEPTED_EXT.test(file.name))
    return "Use uma imagem JPG, PNG ou HEIC.";
  if (file.size > MAX_UPLOAD_BYTES)
    return "A imagem passa de 25 MB. Escolha uma menor.";
  return null;
}

/** Tipo informado ao servidor. HEIC no Windows chega sem tipo: vazio é aceito pelo nome. */
function contentTypeOf(file: File): string {
  if (isAcceptedType(file.type)) return file.type;
  if (/\.png$/i.test(file.name)) return "image/png";
  if (/\.jpe?g$/i.test(file.name)) return "image/jpeg";
  return "";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function uploadCustomerBackground(
  file: File,
  o: { storeSlug: string; rightsConfirmed: boolean },
): Promise<{ uploadId: string; image: ImageRef }> {
  if (!o.rightsConfirmed)
    throw new UploadError("Confirme que você tem direito de usar esta imagem.");
  const invalid = validateUploadFile(file);
  if (invalid) throw new UploadError(invalid);

  const start = await fetch("/api/uploads/customer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      storeSlug: o.storeSlug,
      fileName: file.name,
      contentType: contentTypeOf(file),
      bytes: file.size,
      rightsConfirmed: true,
    }),
  }).catch(() => null);
  if (!start?.ok) {
    const err = (await start?.json().catch(() => null)) as ApiError | null;
    throw new UploadError(
      err?.message ?? "Não conseguimos enviar a imagem. Tente de novo.",
    );
  }
  const { uploadId, uploadUrl, headers } =
    (await start.json()) as CreateCustomerUploadResponse;

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers,
    body: file,
  }).catch(() => null);
  if (!put?.ok)
    throw new UploadError("O envio da imagem falhou. Confira sua internet.");
  const done = await fetch(`/api/uploads/customer/${uploadId}/complete`, {
    method: "POST",
  }).catch(() => null);
  if (!done?.ok)
    throw new UploadError("O envio da imagem falhou. Tente de novo.");

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const r = await fetch(`/api/uploads/customer/${uploadId}`, {
      cache: "no-store",
    }).catch(() => null);
    if (r?.ok) {
      const s = (await r.json()) as CustomerUploadStatusResponse;
      if (s.status === "ready" && s.url && s.pixelSize)
        return { uploadId, image: { url: s.url, pixelSize: s.pixelSize } };
      if (s.status === "failed")
        throw new UploadError(
          s.error ?? "Não conseguimos processar esta imagem. Tente outra.",
        );
    }
    await sleep(1200);
  }
  throw new UploadError(
    "A imagem está demorando para processar. Tente de novo.",
  );
}
