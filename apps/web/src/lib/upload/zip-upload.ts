// Caminho do celular: manda o .zip inteiro em partes (Uppy headless + @uppy/aws-s3 com assinatura no
// servidor). Partes de tamanho fixo (R2 exige partes iguais). Retoma depois de recarregar a página:
// o uploadId fica no localStorage e o Uppy consulta as partes já enviadas (ListParts).
import { MULTIPART_PART_BYTES } from "@capaki/db/upload-rules";
import AwsS3 from "@uppy/aws-s3";
import Uppy from "@uppy/core";
import type {
  ApiError,
  BatchStatusResponse,
  CreateBatchResponse,
  SignZipResponse,
} from "./schemas";

interface ResumeState {
  batchId: string;
  uploadId: string;
  key: string;
  savedAt: number;
}

const STORAGE_KEY = "capaki:zip-upload";
/** Partes órfãs são abortadas pela regra de ciclo de vida do bucket em 7 dias; depois disso não adianta retomar. */
const RESUME_MAX_AGE_MS = 6 * 86_400_000;

const fileKey = (file: File) =>
  `${file.name}|${file.size}|${file.lastModified}`;

function loadResume(file: File): ResumeState | null {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<
      string,
      ResumeState
    >;
    const s = all[fileKey(file)];
    return s && Date.now() - s.savedAt < RESUME_MAX_AGE_MS ? s : null;
  } catch {
    return null;
  }
}

function saveResume(file: File, state: ResumeState | null) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<
      string,
      ResumeState
    >;
    if (state) all[fileKey(file)] = state;
    else delete all[fileKey(file)];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // modo privado / armazenamento bloqueado: sem retomada após recarregar, o resto funciona
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiError | null;
    throw new Error(err?.message ?? `Erro ${res.status}`);
  }
  return (await res.json()) as T;
}

export interface ZipUploadProgress {
  bytesSent: number;
  bytesTotal: number;
  resumed: boolean;
}

export interface ZipUploadHandle {
  /** Resolve com o lote já enfileirado para processamento no servidor. */
  done: Promise<BatchStatusResponse>;
  pause(): void;
  resume(): void;
  cancel(): void;
}

export function uploadZip(
  file: File,
  opts: {
    usage: "cover" | "back";
    themeIds: string[];
    onProgress?: (p: ZipUploadProgress) => void;
  },
): ZipUploadHandle {
  const saved = loadResume(file);
  const uppy = new Uppy({
    autoProceed: false,
    allowMultipleUploadBatches: false,
  });
  let batchId = saved?.batchId ?? "";

  uppy.use(AwsS3, {
    shouldUseMultipart: true,
    getChunkSize: () => MULTIPART_PART_BYTES,
    limit: 1,
    allowedMetaFields: false,
    signRequest: (request) =>
      post<SignZipResponse>("/api/uploads/zip/sign", {
        batchId,
        bytes: file.size,
        request: {
          method: request.method,
          key: request.key,
          uploadId: "uploadId" in request ? request.uploadId : undefined,
          partNumber: "partNumber" in request ? request.partNumber : undefined,
        },
      }),
  });

  const done = (async () => {
    if (!batchId)
      batchId = (
        await post<CreateBatchResponse>("/api/uploads/batches", {
          source: "server_zip",
          usage: opts.usage,
          themeIds: opts.themeIds,
        })
      ).batchId;
    const id = uppy.addFile({
      name: file.name,
      type: "application/zip",
      data: file,
    });
    if (saved)
      uppy.setFileState(id, {
        s3Multipart: { uploadId: saved.uploadId, key: saved.key },
      });

    uppy.on("upload-progress", (_f, p) =>
      opts.onProgress?.({
        bytesSent: p.bytesUploaded,
        bytesTotal: p.bytesTotal ?? file.size,
        resumed: Boolean(saved),
      }),
    );
    uppy.on("s3-multipart:part-uploaded", (f) => {
      const state = uppy.getFile(f.id)?.s3Multipart;
      if (state) saveResume(file, { batchId, ...state, savedAt: Date.now() });
    });

    let result = await uppy.upload();
    // Retomada com uploadId vencido/abortado: começa do zero uma vez.
    if (saved && result && result.failed && result.failed.length > 0) {
      saveResume(file, null);
      uppy.setFileState(id, { s3Multipart: undefined });
      result = await uppy.retryAll();
    }
    if (!result || (result.failed && result.failed.length > 0))
      throw new Error(
        "O envio parou. Verifique a internet e toque em Enviar de novo para continuar de onde parou.",
      );
    saveResume(file, null);
    return post<BatchStatusResponse>("/api/uploads/zip/complete", { batchId });
  })();

  return {
    done,
    pause: () => uppy.pauseAll(),
    resume: () => uppy.resumeAll(),
    cancel: () => uppy.cancelAll(),
  };
}
