// Envio em massa pelo navegador (computador): extrai → sha256 → cria/deduplica → otimiza PNG → PUT direto
// ao armazenamento → confirma. Concorrência ~4, novas tentativas com espera, e retomada natural:
// reenviar o mesmo pacote pula o que já subiu (dedupe por sha256) e retoma o que ficou pela metade.
import type { AnalyzedItem } from "./analyze";
import { isPng, pngHasColorInfo } from "./png";
import type {
  ApiError,
  CompleteArtsResponse,
  CreateArtResult,
  CreateArtsResponse,
  CreateBatchResponse,
} from "./schemas";
import type { SkippedFile } from "./sources";

export interface BulkProgress {
  phase: "uploading" | "finishing" | "done" | "cancelled";
  batchId: string | null;
  total: number;
  /** Enviadas com sucesso (inclui as que já estavam na biblioteca). */
  sent: number;
  duplicates: number;
  failed: { fileName: string; error: string }[];
  bytesSaved: number;
  /** Arquivos em andamento agora (para mostrar "enviando capa-12.png"). */
  current: string[];
}

export interface Optimiser {
  optimise(png: Uint8Array): Promise<Uint8Array>;
}

export interface BulkUploadOptions {
  usage: "cover" | "back";
  themeIds: string[];
  /** Ignorados antes do envio (formato, vazios, ilegíveis): entram no relatório. */
  skipped: SkippedFile[];
  optimiser?: Optimiser | null;
  concurrency?: number;
  onProgress?: (p: BulkProgress) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** Espera entre tentativas (ms); testes usam 0. */
  backoffMs?: number;
  retries?: number;
}

export class UploadError extends Error {}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes as Uint8Array<ArrayBuffer>,
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Se o navegador está offline, espera a conexão voltar. */
async function waitOnline(signal?: AbortSignal) {
  if (typeof navigator === "undefined" || navigator.onLine !== false) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      window.removeEventListener("online", done);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    window.addEventListener("online", done);
    signal?.addEventListener("abort", done);
  });
}

/** Repete `fn` em erro de rede/5xx/429, com espera exponencial. Erros 4xx sobem direto. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  {
    retries = 4,
    backoffMs = 1000,
    signal,
  }: { retries?: number; backoffMs?: number; signal?: AbortSignal } = {},
): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new UploadError("Envio cancelado.");
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (
        err instanceof HttpStatusError &&
        err.status < 500 &&
        err.status !== 429
      )
        throw err;
      await waitOnline(signal);
      if (attempt < retries) await sleep(backoffMs * 3 ** attempt);
    }
  }
  throw last;
}

export class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function api<T>(
  fetchImpl: typeof fetch,
  path: string,
  body: unknown,
): Promise<T> {
  const res = await fetchImpl(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiError | null;
    throw new HttpStatusError(res.status, err?.message ?? `Erro ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function runBulkUpload(
  items: readonly AnalyzedItem[],
  opts: BulkUploadOptions,
): Promise<BulkProgress> {
  const f = opts.fetchImpl ?? fetch.bind(globalThis);
  const retry = {
    retries: opts.retries ?? 4,
    backoffMs: opts.backoffMs ?? 1000,
    signal: opts.signal,
  };
  const queue = items.filter((i) => !i.error);
  const skipped: SkippedFile[] = [
    ...opts.skipped,
    ...items
      .filter((i) => i.error)
      .map((i) => ({
        fileName: i.source.fileName,
        reason: i.error ?? "Ilegível",
      })),
  ];
  const progress: BulkProgress = {
    phase: "uploading",
    batchId: null,
    total: queue.length,
    sent: 0,
    duplicates: 0,
    failed: [],
    bytesSaved: 0,
    current: [],
  };
  const emit = () =>
    opts.onProgress?.({ ...progress, current: [...progress.current] });

  const { batchId } = await withRetry(
    () =>
      api<CreateBatchResponse>(f, "/api/uploads/batches", {
        source: "browser",
        usage: opts.usage,
        themeIds: opts.themeIds,
      }),
    retry,
  );
  progress.batchId = batchId;
  emit();

  const createOne = async (
    item: AnalyzedItem,
    sha256: string,
  ): Promise<CreateArtResult> => {
    const res = await withRetry(
      () =>
        api<CreateArtsResponse>(f, "/api/uploads/arts", {
          batchId,
          usage: opts.usage,
          files: [
            {
              clientId: item.source.id,
              fileName: item.source.fileName,
              sha256,
              bytes: item.source.size,
              contentType: item.source.contentType,
            },
          ],
        }),
      retry,
    );
    const r = res.results[0];
    if (!r) throw new UploadError("Resposta vazia do servidor.");
    return r;
  };

  const uploadOne = async (item: AnalyzedItem) => {
    const name = item.source.fileName;
    progress.current.push(name);
    emit();
    try {
      const original = await item.source.read();
      const sha256 = await sha256Hex(original);
      let created = await createOne(item, sha256);
      if (created.status === "duplicate") {
        progress.duplicates++;
        progress.sent++;
        skipped.push({ fileName: name, reason: "Já estava na sua biblioteca" });
        return;
      }
      let body = original;
      if (opts.optimiser && isPng(original) && !pngHasColorInfo(original)) {
        body = await opts.optimiser.optimise(original);
        progress.bytesSaved += original.length - body.length;
      }
      const blob = new Blob([body as Uint8Array<ArrayBuffer>], {
        type: item.source.contentType,
      });
      await withRetry(async () => {
        if (created.status !== "upload") return;
        const res = await f(created.uploadUrl, {
          method: "PUT",
          headers: created.headers,
          body: blob,
          signal: opts.signal,
        });
        if (res.status === 403) {
          // URL assinada venceu (aba parada muito tempo): pede outra e tenta de novo.
          created = await createOne(item, sha256);
          throw new HttpStatusError(503, "URL renovada");
        }
        if (!res.ok)
          throw new HttpStatusError(
            res.status,
            `Armazenamento respondeu ${res.status}`,
          );
      }, retry);
      const done = await withRetry(
        () =>
          api<CompleteArtsResponse>(f, "/api/uploads/arts/complete", {
            artIds: [created.artId],
          }),
        retry,
      );
      const result = done.results[0];
      if (!result?.ok)
        throw new UploadError(result?.error ?? "O arquivo não chegou.");
    } catch (err) {
      if (opts.signal?.aborted) return;
      progress.failed.push({
        fileName: name,
        error: err instanceof Error ? err.message : "Falha no envio",
      });
      return;
    } finally {
      progress.current = progress.current.filter((n) => n !== name);
    }
    progress.sent++;
    emit();
  };

  let next = 0;
  const worker = async () => {
    while (next < queue.length && !opts.signal?.aborted) {
      const item = queue[next++];
      if (!item) continue;
      await uploadOne(item);
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(opts.concurrency ?? 4, queue.length) },
      worker,
    ),
  );
  if (opts.signal?.aborted) {
    progress.phase = "cancelled";
    emit();
    return progress;
  }
  progress.phase = "finishing";
  emit();
  await withRetry(
    () => api(f, `/api/uploads/batches/${batchId}/finish`, { skipped }),
    retry,
  );
  progress.phase = "done";
  emit();
  return progress;
}
