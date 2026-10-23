"use client";
// Envio da imagem da cliente ("faça você mesmo") direto para o armazenamento.
// API ASSUMIDA (módulo de upload ainda sem README quando isto foi escrito):
//   POST /api/uploads/customer {storeSlug, fileName, contentType, size, rightsConfirmed} → {uploadId, putUrl}
//   PUT putUrl (corpo = arquivo)
//   POST /api/uploads/customer/{id}/complete
//   GET  /api/uploads/customer/{id} → {status, url, pixelSize}  (consultado até status = "ready")
// Em desenvolvimento, se a API ainda não existir (404), usa a imagem local do navegador (DEV ONLY).
import type { ImageRef } from "@/components/editor/contract";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const ACCEPTED = /^image\/(jpeg|png|heic|heif)$/;
const ACCEPTED_EXT = /\.(jpe?g|png|heic|heif)$/i;

export class UploadError extends Error {}

export function validateUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (!ACCEPTED.test(file.type) && !ACCEPTED_EXT.test(file.name))
    return "Use uma imagem JPG, PNG ou HEIC.";
  if (file.size > MAX_UPLOAD_BYTES)
    return "A imagem passa de 25 MB. Escolha uma menor.";
  return null;
}

function contentTypeOf(file: File): string {
  if (file.type) return file.type;
  return /\.png$/i.test(file.name)
    ? "image/png"
    : /\.hei[cf]$/i.test(file.name)
      ? "image/heic"
      : "image/jpeg";
}

async function devLocalFallback(
  file: File,
): Promise<{ uploadId: string; image: ImageRef }> {
  const url = URL.createObjectURL(file);
  const pixelSize = await new Promise<{ width: number; height: number }>(
    (resolve, reject) => {
      const img = new Image();
      img.onload = () =>
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () =>
        reject(new UploadError("Não foi possível ler a imagem."));
      img.src = url;
    },
  );
  return {
    uploadId: `dev-local-${crypto.randomUUID()}`,
    image: { url, pixelSize },
  };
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

  const contentType = contentTypeOf(file);
  const start = await fetch("/api/uploads/customer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      storeSlug: o.storeSlug,
      fileName: file.name,
      contentType,
      size: file.size,
      rightsConfirmed: true,
    }),
  }).catch(() => null);
  if (start?.status === 404 && process.env.NODE_ENV !== "production")
    return devLocalFallback(file);
  if (!start?.ok)
    throw new UploadError("Não conseguimos enviar a imagem. Tente de novo.");
  const { uploadId, putUrl } = (await start.json()) as {
    uploadId: string;
    putUrl: string;
  };

  const put = await fetch(putUrl, {
    method: "PUT",
    headers: { "content-type": contentType },
    body: file,
  }).catch(() => null);
  if (!put?.ok)
    throw new UploadError("O envio da imagem falhou. Confira sua internet.");
  await fetch(`/api/uploads/customer/${uploadId}/complete`, { method: "POST" });

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const r = await fetch(`/api/uploads/customer/${uploadId}`).catch(
      () => null,
    );
    if (r?.ok) {
      const s = (await r.json()) as {
        status: string;
        url?: string;
        pixelSize?: { width: number; height: number };
      };
      if (s.status === "ready" && s.url && s.pixelSize)
        return { uploadId, image: { url: s.url, pixelSize: s.pixelSize } };
      if (s.status === "failed")
        throw new UploadError(
          "Não conseguimos processar esta imagem. Tente outra.",
        );
    }
    await sleep(1200);
  }
  throw new UploadError(
    "A imagem está demorando para processar. Tente de novo.",
  );
}
