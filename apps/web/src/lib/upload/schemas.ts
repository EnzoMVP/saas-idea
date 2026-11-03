// Contratos das rotas /api/uploads/* (validados no servidor; tipos usados pelo cliente).
import {
  ART_CONTENT_TYPES,
  MAX_ART_BYTES,
  MAX_CUSTOMER_INTERIOR_BYTES,
  MAX_ZIP_BYTES,
} from "@capaki/db/upload-rules";
import { z } from "zod";

const usage = z.enum(["cover", "back"]);

export const createBatchBody = z.object({
  source: z.enum(["browser", "server_zip"]),
  usage: usage.default("cover"),
  themeIds: z.array(z.uuid()).max(20).default([]),
});
export type CreateBatchBody = z.input<typeof createBatchBody>;
export interface CreateBatchResponse {
  batchId: string;
}

export const createArtsBody = z.object({
  batchId: z.uuid().nullish(),
  usage: usage.default("cover"),
  files: z
    .array(
      z.object({
        /** Identificador do arquivo no navegador (devolvido na resposta). */
        clientId: z.string().min(1).max(100),
        fileName: z.string().min(1).max(255),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        bytes: z.number().int().positive().max(MAX_ART_BYTES),
        contentType: z.enum(ART_CONTENT_TYPES),
      }),
    )
    .min(1)
    .max(50),
});
export type CreateArtsBody = z.input<typeof createArtsBody>;
export type CreateArtResult =
  | {
      clientId: string;
      artId: string;
      status: "upload";
      uploadUrl: string;
      /** Cabeçalhos que o PUT precisa mandar (a URL foi assinada com eles). */
      headers: Record<string, string>;
    }
  | { clientId: string; artId: string; status: "duplicate" };
export interface CreateArtsResponse {
  results: CreateArtResult[];
}

export const completeArtsBody = z.object({
  artIds: z.array(z.uuid()).min(1).max(50),
});
export interface CompleteArtsResponse {
  results: { artId: string; ok: boolean; error?: string }[];
}

export const finishBatchBody = z.object({
  skipped: z
    .array(
      z.object({
        fileName: z.string().max(255),
        reason: z.string().max(200),
      }),
    )
    .max(5000)
    .default([]),
});
export type FinishBatchBody = z.input<typeof finishBatchBody>;

/** Pedido de assinatura do Uppy (@uppy/aws-s3 `signRequest`). */
export const signZipBody = z.object({
  batchId: z.uuid(),
  request: z.object({
    method: z.enum(["PUT", "POST", "GET", "DELETE"]),
    key: z.string().max(512),
    uploadId: z.string().max(1024).optional(),
    partNumber: z.number().int().min(1).max(10_000).optional(),
  }),
  /** Tamanho do .zip (para recusar cedo pacotes grandes demais). */
  bytes: z.number().int().positive().max(MAX_ZIP_BYTES).optional(),
});
export interface SignZipResponse {
  url: string;
  key?: string;
  headers?: Record<string, string>;
}

export const completeZipBody = z.object({ batchId: z.uuid() });

export interface BatchStatusResponse {
  id: string;
  source: "browser" | "server_zip";
  usage: "cover" | "back";
  status: "uploading" | "processing" | "done" | "failed";
  total: number;
  processed: number;
  failed: number;
  report: unknown;
}

// ── Imagem da cliente (loja pública) ────────────────────────────────────────

export const createCustomerUploadBody = z.object({
  storeSlug: z.string().min(1).max(64),
  /** Onde o arquivo vai: imagem da capa, miolo (PDF) ou envelope canguru (imagem ou PDF). */
  target: z.enum(["cover", "interior", "envelope"]).default("cover"),
  fileName: z.string().min(1).max(255),
  /**
   * Tipo informado pelo navegador; vazio é aceito quando o nome diz o formato (HEIC no Windows).
   * O servidor confere contra as regras de cada lugar (`CUSTOMER_FILE_RULES`).
   */
  contentType: z.string().max(100),
  /** Limite por lugar conferido no servidor; aqui só o maior (miolo, 50 MB). */
  bytes: z.number().int().positive().max(MAX_CUSTOMER_INTERIOR_BYTES),
  rightsConfirmed: z.literal(true),
});
export type CreateCustomerUploadBody = z.input<typeof createCustomerUploadBody>;
export interface CreateCustomerUploadResponse {
  uploadId: string;
  uploadUrl: string;
  /** Mande exatamente estes cabeçalhos no PUT. */
  headers: Record<string, string>;
  expiresAt: string;
}

export interface CustomerUploadStatusResponse {
  uploadId: string;
  kind: "cover" | "interior" | "envelope";
  fileName: string | null;
  contentType: string | null;
  status: "uploading" | "processing" | "ready" | "failed";
  /** Versão web (WebP ~1600px). Só quando `ready`. */
  url: string | null;
  /** Tamanho do ORIGINAL normalizado (para DPI e enquadramento). Só quando `ready`. */
  pixelSize: { width: number; height: number } | null;
  error: string | null;
}

export interface ApiError {
  error: string;
  message: string;
}
