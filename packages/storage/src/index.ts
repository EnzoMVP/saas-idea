// Armazenamento de arquivos (Cloudflare R2 em produção, SeaweedFS no desenvolvimento). API S3.
// Bucket privado: nada é público. O navegador só recebe URLs assinadas e temporárias.

import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateBucketCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export * from "./keys";

let client: S3Client | undefined;
let presigner: S3Client | undefined;

export function bucket(): string {
  return process.env.S3_BUCKET ?? "capaki-dev";
}

function createClient(endpoint: string): S3Client {
  return new S3Client({
    region: process.env.S3_REGION ?? "auto",
    endpoint,
    forcePathStyle: true,
    // URLs assinadas não podem carregar checksum do corpo (o navegador envia outro corpo). Exigência do R2 também.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "devaccess",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "devsecret123",
    },
  });
}

const serverEndpoint = () => process.env.S3_ENDPOINT ?? "http://localhost:8333";

export function s3(): S3Client {
  client ??= createClient(serverEndpoint());
  return client;
}

/**
 * Cliente usado só para assinar URLs que o NAVEGADOR acessa. Igual ao `s3()`, a menos que
 * S3_PUBLIC_ENDPOINT esteja definido: útil quando o servidor fala com o armazenamento por um endereço
 * interno que o navegador não alcança (demo por túnel, compose com nome de serviço). Vazio no R2.
 */
export function s3Presigner(): S3Client {
  const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT;
  if (!publicEndpoint) return s3();
  presigner ??= createClient(publicEndpoint);
  return presigner;
}

/** Cria o bucket de desenvolvimento se não existir (no R2 o bucket é criado no painel). */
export async function ensureBucket(): Promise<void> {
  try {
    await s3().send(new HeadBucketCommand({ Bucket: bucket() }));
  } catch {
    await s3().send(new CreateBucketCommand({ Bucket: bucket() }));
  }
}

export async function putObject(
  key: string,
  body: Uint8Array | Buffer | string,
  contentType: string,
): Promise<void> {
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const res = await s3().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  if (!res.Body) throw new Error(`objeto vazio: ${key}`);
  return res.Body.transformToByteArray();
}

export async function getObjectStream(key: string): Promise<ReadableStream> {
  const res = await s3().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  if (!res.Body) throw new Error(`objeto vazio: ${key}`);
  return res.Body.transformToWebStream();
}

export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Apaga tudo sob um prefixo (ex.: arquivos de um pedido). */
export async function deletePrefix(prefix: string): Promise<number> {
  let deleted = 0;
  let token: string | undefined;
  do {
    const page = await s3().send(
      new ListObjectsV2Command({
        Bucket: bucket(),
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    const keys = (page.Contents ?? []).flatMap((o) =>
      o.Key ? [{ Key: o.Key }] : [],
    );
    if (keys.length > 0) {
      await s3().send(
        new DeleteObjectsCommand({
          Bucket: bucket(),
          Delete: { Objects: keys },
        }),
      );
      deleted += keys.length;
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return deleted;
}

/** URL temporária de leitura (ex.: download do PDF pela vendedora, imagem web na loja). */
export function signedGetUrl(
  key: string,
  expiresInSeconds = 3600,
  downloadName?: string,
): Promise<string> {
  return getSignedUrl(
    s3Presigner(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: downloadName
        ? `attachment; filename="${downloadName.replaceAll('"', "")}"`
        : undefined,
    }),
    { expiresIn: expiresInSeconds },
  );
}

/** URL temporária para o navegador enviar um arquivo pequeno direto ao armazenamento (PUT). */
export function signedPutUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 900,
): Promise<string> {
  return getSignedUrl(
    s3Presigner(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: expiresInSeconds },
  );
}

// ── Upload multipart (arquivos grandes, retomável) ─────────────────────────────

export async function createMultipartUpload(
  key: string,
  contentType: string,
): Promise<string> {
  const res = await s3().send(
    new CreateMultipartUploadCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
    }),
  );
  if (!res.UploadId) throw new Error("multipart sem UploadId");
  return res.UploadId;
}

export function signedUploadPartUrl(
  key: string,
  uploadId: string,
  partNumber: number,
  expiresInSeconds = 3600,
): Promise<string> {
  return getSignedUrl(
    s3Presigner(),
    new UploadPartCommand({
      Bucket: bucket(),
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[],
): Promise<void> {
  await s3().send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket(),
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: [...parts].sort((a, b) => a.PartNumber - b.PartNumber),
      },
    }),
  );
}

export async function abortMultipartUpload(
  key: string,
  uploadId: string,
): Promise<void> {
  await s3().send(
    new AbortMultipartUploadCommand({
      Bucket: bucket(),
      Key: key,
      UploadId: uploadId,
    }),
  );
}
