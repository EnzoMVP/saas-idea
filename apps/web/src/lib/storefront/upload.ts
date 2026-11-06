"use client";
// Envio da imagem da cliente ("faça você mesmo") direto para o armazenamento (rotas /api/uploads/customer):
//   POST /api/uploads/customer → {uploadId, uploadUrl, headers}
//   PUT uploadUrl com exatamente esses cabeçalhos (corpo = arquivo)
//   POST /api/uploads/customer/{id}/complete
//   GET  /api/uploads/customer/{id} → {status, url, pixelSize} (consultado até status = "ready")
import {
  CUSTOMER_CONTENT_TYPES,
  CUSTOMER_FILE_RULES,
  type CustomerFileTarget,
  customerContentType,
  formatBytes,
  isPdfType,
  MAX_CUSTOMER_BYTES,
} from "@capaki/db/upload-rules";
import type { ImageRef } from "@/components/editor/contract";
import type {
  ApiError,
  CreateCustomerUploadResponse,
  CustomerUploadStatusResponse,
} from "@/lib/upload/schemas";
import type { CustomerFileView } from "./types";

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
  const s = await sendCustomerFile(file, {
    storeSlug: o.storeSlug,
    target: "cover",
    contentType: contentTypeOf(file),
  });
  if (!s.url || !s.pixelSize)
    throw new UploadError(
      "Não conseguimos processar esta imagem. Tente outra.",
    );
  return {
    uploadId: s.uploadId,
    image: { url: s.url, pixelSize: s.pixelSize },
  };
}

/** Formatos aceitos no seletor de arquivo de cada lugar (atributo `accept`). */
export const CUSTOMER_FILE_ACCEPT: Record<"interior" | "envelope", string> = {
  interior: "application/pdf,.pdf",
  envelope:
    "image/jpeg,image/png,image/heic,image/heif,.heic,.heif,application/pdf,.pdf",
};

export function validateCustomerFile(
  target: "interior" | "envelope",
  file: { name: string; type: string; size: number },
): string | null {
  if (!customerContentType(target, file.name, file.type))
    return target === "interior"
      ? "Envie o miolo em PDF."
      : "Use uma imagem JPG, PNG ou HEIC, ou um PDF.";
  const max = CUSTOMER_FILE_RULES[target].maxBytes;
  if (file.size > max)
    return `O arquivo passa de ${formatBytes(max)}. Escolha um menor.`;
  return null;
}

/** Miolo (PDF) ou envelope canguru (imagem ou PDF) da cliente: segue para a vendedora como enviado. */
export async function uploadCustomerFile(
  file: File,
  o: {
    storeSlug: string;
    target: "interior" | "envelope";
    rightsConfirmed: boolean;
  },
): Promise<CustomerFileView> {
  if (!o.rightsConfirmed)
    throw new UploadError(
      "Confirme que você tem direito de usar este arquivo.",
    );
  const invalid = validateCustomerFile(o.target, file);
  if (invalid) throw new UploadError(invalid);
  const contentType = customerContentType(o.target, file.name, file.type) ?? "";
  const s = await sendCustomerFile(file, {
    storeSlug: o.storeSlug,
    target: o.target,
    contentType,
  });
  return {
    uploadId: s.uploadId,
    kind: o.target,
    fileName: file.name,
    contentType,
    image:
      !isPdfType(contentType) && s.url && s.pixelSize
        ? { url: s.url, pixelSize: s.pixelSize }
        : null,
  };
}

/** POST → PUT → complete → espera ficar pronto. */
async function sendCustomerFile(
  file: File,
  o: { storeSlug: string; target: CustomerFileTarget; contentType: string },
): Promise<CustomerUploadStatusResponse> {
  const start = await fetch("/api/uploads/customer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      storeSlug: o.storeSlug,
      target: o.target,
      fileName: file.name,
      contentType: o.contentType,
      bytes: file.size,
      rightsConfirmed: true,
    }),
  }).catch(() => null);
  if (!start?.ok) {
    const err = (await start?.json().catch(() => null)) as ApiError | null;
    throw new UploadError(
      err?.message ?? "Não conseguimos enviar o arquivo. Tente de novo.",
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
    throw new UploadError("O envio do arquivo falhou. Confira sua internet.");
  const done = await fetch(`/api/uploads/customer/${uploadId}/complete`, {
    method: "POST",
  }).catch(() => null);
  if (!done?.ok) {
    const err = (await done?.json().catch(() => null)) as ApiError | null;
    throw new UploadError(
      err?.message ?? "O envio do arquivo falhou. Tente de novo.",
    );
  }
  const first = (await done.json()) as CustomerUploadStatusResponse;
  if (first.status === "ready") return first;

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const r = await fetch(`/api/uploads/customer/${uploadId}`, {
      cache: "no-store",
    }).catch(() => null);
    if (r?.ok) {
      const s = (await r.json()) as CustomerUploadStatusResponse;
      if (s.status === "ready") return s;
      if (s.status === "failed")
        throw new UploadError(
          s.error ?? "Não conseguimos processar este arquivo. Tente outro.",
        );
    }
    await sleep(1200);
  }
  throw new UploadError(
    "O arquivo está demorando para processar. Tente de novo.",
  );
}
