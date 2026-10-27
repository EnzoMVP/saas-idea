// Análise antes do envio: tamanho em pixels de cada arquivo e DPI efetivo em cada tamanho de produto ativo.
import { artDpiBySize, type DpiSize, type SizeDpi } from "@capaki/db/art-dpi";
import { readImageSize } from "./image-size";
import type { UploadSource } from "./sources";

export interface AnalyzedItem {
  source: UploadSource;
  /** null para PDF (rasterizado no servidor a 300 DPI) ou cabeçalho ilegível. */
  pixelSize: { width: number; height: number } | null;
  dpi: SizeDpi[];
  lowDpi: SizeDpi[];
  /** Arquivo que não deu para ler: não é enviado. */
  error: string | null;
}

export function analyzeHeader(
  source: UploadSource,
  head: Uint8Array | null,
  sizes: readonly DpiSize[],
): AnalyzedItem {
  if (source.contentType === "application/pdf")
    return { source, pixelSize: null, dpi: [], lowDpi: [], error: null };
  const header = head ? readImageSize(head) : null;
  if (!header || header.width < 1 || header.height < 1)
    return {
      source,
      pixelSize: null,
      dpi: [],
      lowDpi: [],
      error: "Não conseguimos ler esta imagem (arquivo corrompido?)",
    };
  const pixelSize = { width: header.width, height: header.height };
  const dpi = artDpiBySize(pixelSize, sizes);
  return {
    source,
    pixelSize,
    dpi,
    lowDpi: dpi.filter((d) => d.low),
    error: null,
  };
}

/** Analisa as fontes com concorrência limitada, lendo só o começo de cada arquivo. */
export async function analyzeSources(
  sources: readonly UploadSource[],
  sizes: readonly DpiSize[],
  onProgress?: (done: number, total: number) => void,
  concurrency = 4,
): Promise<AnalyzedItem[]> {
  const out: AnalyzedItem[] = new Array(sources.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < sources.length) {
      const i = next++;
      const source = sources[i];
      if (!source) continue;
      let head: Uint8Array | null = null;
      if (source.contentType !== "application/pdf") {
        try {
          head = await source.readHead();
          // Cabeçalho além dos primeiros bytes (EXIF enorme): lê tudo uma vez.
          if (!readImageSize(head) && head.length < source.size)
            head = await source.read();
        } catch {
          head = null;
        }
      }
      out[i] = analyzeHeader(source, head, sizes);
      onProgress?.(++done, sources.length);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, sources.length) }, worker),
  );
  return out;
}

export interface AnalysisSummary {
  ready: number;
  unreadable: number;
  pdfs: number;
  lowDpiItems: number;
  /** Por tamanho: quantas capas ficam com DPI baixo. */
  bySize: { sizeId: string; name: string; count: number; minDpi: number }[];
  totalBytes: number;
}

export function summarize(items: readonly AnalyzedItem[]): AnalysisSummary {
  const bySize = new Map<
    string,
    { name: string; count: number; minDpi: number }
  >();
  let unreadable = 0;
  let pdfs = 0;
  let lowDpiItems = 0;
  let totalBytes = 0;
  for (const item of items) {
    totalBytes += item.source.size;
    if (item.error) {
      unreadable++;
      continue;
    }
    if (item.source.contentType === "application/pdf") pdfs++;
    if (item.lowDpi.length) lowDpiItems++;
    for (const d of item.lowDpi) {
      const e = bySize.get(d.sizeId) ?? {
        name: `${d.productName} ${d.sizeLabel}`,
        count: 0,
        minDpi: Number.POSITIVE_INFINITY,
      };
      e.count++;
      e.minDpi = Math.min(e.minDpi, d.dpi);
      bySize.set(d.sizeId, e);
    }
  }
  return {
    ready: items.length - unreadable,
    unreadable,
    pdfs,
    lowDpiItems,
    bySize: [...bySize.entries()].map(([sizeId, v]) => ({ sizeId, ...v })),
    totalBytes,
  };
}
