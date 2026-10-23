// Entradas do gerador de PDF. Só dados e bytes — nenhuma I/O aqui.

import type { PrintFont } from "../text/font";
import type { CoverDesign, PrintSpec } from "../types";

export type Bytes = Uint8Array | ArrayBuffer;

export interface OrderInfo {
  /** Número exibido como `#1234`. */
  number: string | number;
  createdAt: Date | string;
  customerName: string;
  customerWhatsapp: string;
  totalCents: number;
  storeName?: string;
}

export interface OptionChoice {
  label: string;
  value: string;
}

export interface OrderItemInput {
  productName: string;
  /** Rótulo do tamanho (ex.: "A5"). */
  sizeLabel: string;
  spec: PrintSpec;
  design: CoverDesign;
  quantity: number;
  /** Todas as opções escolhidas (miolo, calendário, arame...), na ordem de exibição. */
  options: OptionChoice[];
  /** Avisos extras vindos do pedido; os de DPI/texto/fonte são calculados aqui. */
  warnings?: string[];
}

export interface PdfAssets {
  /**
   * Bytes JPEG/PNG (sRGB, 8 bits) por id: `artId` das artes e `uploadId` das imagens da cliente.
   * O worker já deve ter reamostrado para 300 DPI (`resampledPixelSize`).
   */
  images: Record<string, Bytes>;
  /** Fonte de cada `fontId` usado nas caixas de texto (bytes ou já carregada). */
  fonts: Record<string, Bytes | PrintFont>;
}

/** Fontes da interface do PDF (ficha, legendas). Padrão: Noto Sans embutida em `assets/fonts`. */
export interface UiFonts {
  regular: Bytes;
  bold: Bytes;
}

export interface OrderPdfInput {
  order: OrderInfo;
  items: OrderItemInput[];
  assets: PdfAssets;
  uiFonts?: UiFonts;
}
