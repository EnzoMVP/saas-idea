// DPI efetivo de uma arte em cada tamanho de produto e relatório de importação.
// Puro (sem I/O): usado no navegador (aviso antes de enviar), no painel e no worker (relatório final).
// Import seguro no cliente: `@capaki/db/art-dpi` não puxa o driver do banco.
import {
  type BackgroundAdjust,
  coverFitRect,
  effectiveDpi,
  LOW_DPI_THRESHOLD,
  type PrintSpec,
  pieceGeometry,
  type Size,
} from "@capaki/print-engine";

/** Um tamanho de produto, com o que basta para calcular o DPI. */
export interface DpiSize {
  sizeId: string;
  sizeLabel: string;
  productId: string;
  productName: string;
  printSpec: PrintSpec;
}

export interface SizeDpi {
  sizeId: string;
  sizeLabel: string;
  productId: string;
  productName: string;
  /** Arredondado para baixo (o aviso nunca é otimista). */
  dpi: number;
  low: boolean;
}

/** DPI efetivo da arte enquadrada (cover-fit + ajuste opcional) na peça impressa do tamanho. */
export function artDpiForSpec(
  pixelSize: Size,
  spec: PrintSpec,
  adjust?: BackgroundAdjust,
): number {
  const box = pieceGeometry(spec, "front").printBox;
  return Math.floor(
    effectiveDpi(pixelSize, coverFitRect(pixelSize, box, adjust)),
  );
}

/**
 * DPI da arte em cada tamanho onde ela aparece. `productIds` null = todos os produtos.
 * `adjustBySize` vem de `designs.adjust_by_size` (zoom reduz o DPI).
 */
export function artDpiBySize(
  pixelSize: Size,
  sizes: readonly DpiSize[],
  productIds: readonly string[] | null = null,
  adjustBySize: Readonly<Record<string, BackgroundAdjust>> = {},
): SizeDpi[] {
  return sizes
    .filter((s) => productIds === null || productIds.includes(s.productId))
    .map((s) => {
      const dpi = artDpiForSpec(pixelSize, s.printSpec, adjustBySize[s.sizeId]);
      return {
        sizeId: s.sizeId,
        sizeLabel: s.sizeLabel,
        productId: s.productId,
        productName: s.productName,
        dpi,
        low: dpi < LOW_DPI_THRESHOLD,
      };
    });
}

/** Rótulo curto para listas: "Agenda 2027 A5". */
export function sizeName(s: Pick<DpiSize, "productName" | "sizeLabel">) {
  return `${s.productName} ${s.sizeLabel}`;
}

// ── Relatório de importação ─────────────────────────────────────────────────

export interface ImportReportArt {
  id: string;
  fileName: string;
  status: "uploading" | "processing" | "ready" | "failed";
  error: string | null;
  pixelWidth: number | null;
  pixelHeight: number | null;
  productIds: string[] | null;
  /** Avisos de qualidade do arquivo (formato/compressão). */
  qualityNotes?: string[] | null;
}

export interface ImportReport {
  total: number;
  ready: number;
  failed: { artId: string; fileName: string; error: string }[];
  /** Arquivos ignorados antes de virar capa (repetidos, formato não suportado, vazios...). */
  skipped: { fileName: string; reason: string }[];
  /** Capas com DPI baixo em pelo menos um tamanho, com os tamanhos afetados. */
  lowDpi: {
    artId: string;
    fileName: string;
    sizes: { sizeId: string; name: string; dpi: number }[];
  }[];
  /** Quantas capas ficaram com DPI baixo por tamanho (para o resumo). */
  lowDpiBySize: { sizeId: string; name: string; count: number }[];
  /** Capas cujo arquivo já veio com perda (JPG muito comprimido, GIF...) ou foi convertido (CMYK). */
  quality?: { artId: string; fileName: string; notes: string[] }[];
  finishedAt: string;
}

export function buildImportReport(
  arts: readonly ImportReportArt[],
  sizes: readonly DpiSize[],
  skipped: ImportReport["skipped"] = [],
  now: Date = new Date(),
): ImportReport {
  const lowDpi: ImportReport["lowDpi"] = [];
  const bySize = new Map<string, { name: string; count: number }>();
  for (const s of sizes) bySize.set(s.sizeId, { name: sizeName(s), count: 0 });

  let ready = 0;
  const failed: ImportReport["failed"] = [];
  const quality: NonNullable<ImportReport["quality"]> = [];
  for (const art of arts) {
    if (art.status === "failed") {
      failed.push({
        artId: art.id,
        fileName: art.fileName,
        error: art.error ?? "Erro desconhecido",
      });
      continue;
    }
    if (art.status !== "ready" || !art.pixelWidth || !art.pixelHeight) continue;
    ready++;
    if (art.qualityNotes?.length)
      quality.push({
        artId: art.id,
        fileName: art.fileName,
        notes: art.qualityNotes,
      });
    const low = artDpiBySize(
      { width: art.pixelWidth, height: art.pixelHeight },
      sizes,
      art.productIds,
    ).filter((d) => d.low);
    if (low.length === 0) continue;
    lowDpi.push({
      artId: art.id,
      fileName: art.fileName,
      sizes: low.map((d) => ({
        sizeId: d.sizeId,
        name: sizeName(d),
        dpi: d.dpi,
      })),
    });
    for (const d of low) {
      const entry = bySize.get(d.sizeId);
      if (entry) entry.count++;
    }
  }

  return {
    total: arts.length,
    ready,
    failed,
    skipped: [...skipped],
    lowDpi,
    lowDpiBySize: [...bySize.entries()]
      .filter(([, v]) => v.count > 0)
      .map(([sizeId, v]) => ({ sizeId, name: v.name, count: v.count })),
    quality,
    finishedAt: now.toISOString(),
  };
}
