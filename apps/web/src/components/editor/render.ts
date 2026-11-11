// Desenho de uma peça num canvas 2D (prévia 2D, miniaturas, texturas do 3D). Texto = contornos do
// `layoutTextBox` (Path2D do path SVG em mm), nunca `fillText`. Mesmo recorte do PDF: fundo na printBox,
// textos e tarjas na área segura.

import {
  type CoverDesign,
  type PieceSide,
  type PrintSpec,
  type Rect,
  textGradient,
} from "@capaki/print-engine";
import { getLoadedPrintFont, loadPrintFont } from "@/lib/fonts/client";
import type { FontOption, ImageRef } from "./contract";
import { GUIDE_COLORS, guideShapes } from "./guides";
import { loadImage } from "./images";
import { buildCoverModel, type CoverModel, type FontLookup } from "./model";

export type CanvasImages = Record<string, CanvasImageSource | undefined>;

export interface DrawOptions {
  pxPerMm: number;
  /** "print": peça inteira (com sangria/dobra). "trim": só a área de corte (3D, miniaturas). */
  crop?: "print" | "trim";
  showGuides?: boolean;
  spec?: PrintSpec;
  /** Cor de fundo enquanto a imagem não carregou. */
  placeholder?: string;
}

function clip(ctx: CanvasRenderingContext2D, r: Rect) {
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.width, r.height);
  ctx.clip();
}

/** Área (mm) que o canvas mostra. */
export function viewRect(model: CoverModel, crop: "print" | "trim"): Rect {
  return crop === "trim" ? model.geometry.trimBox : model.geometry.printBox;
}

export function drawCoverModel(
  ctx: CanvasRenderingContext2D,
  model: CoverModel,
  images: CanvasImages,
  opts: DrawOptions,
): void {
  const view = viewRect(model, opts.crop ?? "print");
  const { printBox, safeBox } = model.geometry;
  ctx.save();
  ctx.scale(opts.pxPerMm, opts.pxPerMm);
  ctx.translate(-view.x, -view.y);

  ctx.save();
  clip(ctx, printBox);
  const bg = model.background;
  const img = bg.kind === "image" ? images[bg.imageKey] : undefined;
  if (bg.kind === "solid") {
    ctx.fillStyle = bg.colorHex;
    ctx.fillRect(printBox.x, printBox.y, printBox.width, printBox.height);
  } else if (img) {
    const r = bg.drawRect;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, r.x, r.y, r.width, r.height);
  } else {
    ctx.fillStyle = opts.placeholder ?? "#f1ece6";
    ctx.fillRect(printBox.x, printBox.y, printBox.width, printBox.height);
  }
  ctx.restore();

  if (model.texts.length > 0) {
    ctx.save();
    clip(ctx, safeBox);
    for (const t of model.texts) {
      if (!t.layout) continue;
      const plate = t.box.plate;
      if (plate?.enabled && t.platePath) {
        ctx.globalAlpha = Math.min(1, Math.max(0, plate.opacity));
        ctx.fillStyle = plate.colorHex;
        ctx.fill(new Path2D(t.platePath), "nonzero");
        ctx.globalAlpha = 1;
      }
      const g = textGradient(t.box, t.layout.textRect);
      if (g) {
        const fill = ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
        for (const s of g.stops) fill.addColorStop(s.offset, s.colorHex);
        ctx.fillStyle = fill;
      } else ctx.fillStyle = t.box.colorHex;
      ctx.fill(new Path2D(t.layout.path), "nonzero");
    }
    ctx.restore();
  }

  if (opts.showGuides && opts.spec) {
    const g = guideShapes(opts.spec, model.geometry);
    const px = 1 / opts.pxPerMm;
    ctx.fillStyle = GUIDE_COLORS.excess;
    for (const band of g.excessBands)
      ctx.fillRect(band.x, band.y, band.width, band.height);
    ctx.fillStyle = GUIDE_COLORS.binding;
    ctx.fillRect(g.binding.x, g.binding.y, g.binding.width, g.binding.height);
    ctx.lineWidth = px;
    ctx.strokeStyle = GUIDE_COLORS.trim;
    ctx.strokeRect(g.trim.x, g.trim.y, g.trim.width, g.trim.height);
    ctx.setLineDash([4 * px, 3 * px]);
    ctx.strokeStyle = GUIDE_COLORS.safe;
    ctx.strokeRect(g.safe.x, g.safe.y, g.safe.width, g.safe.height);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export interface RenderCoverInput {
  spec: PrintSpec;
  design: CoverDesign;
  side: PieceSide;
  fontFor: FontLookup;
  images: CanvasImages;
  pxPerMm: number;
  crop?: "print" | "trim";
  showGuides?: boolean;
  /** Canvas para reaproveitar (evita alocar a cada atualização). */
  canvas?: HTMLCanvasElement;
}

/** Desenha a peça num canvas fora da tela, no tamanho `pxPerMm`. */
export function renderCoverToCanvas(
  input: RenderCoverInput,
): HTMLCanvasElement {
  const model = buildCoverModel(
    input.spec,
    input.design,
    input.side,
    input.fontFor,
  );
  const view = viewRect(model, input.crop ?? "print");
  const canvas = input.canvas ?? document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(view.width * input.pxPerMm));
  canvas.height = Math.max(1, Math.round(view.height * input.pxPerMm));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2D indisponível");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCoverModel(ctx, model, input.images, {
    pxPerMm: input.pxPerMm,
    crop: input.crop,
    showGuides: input.showGuides,
    spec: input.spec,
  });
  return canvas;
}

/** Chaves de imagem usadas pelo design (frente e contracapa). */
export function designImageKeys(design: CoverDesign): string[] {
  const keys: string[] = [];
  const bg = design.background;
  if (bg.kind === "art") keys.push(bg.artId);
  if (bg.kind === "upload") keys.push(bg.uploadId);
  if (design.backCover.kind === "art") keys.push(design.backCover.artId);
  return keys;
}

/**
 * Versão assíncrona: carrega fontes e imagens do design e desenha. Use para miniaturas, carrinho,
 * listas de pedido e texturas.
 */
export async function renderCoverImage(input: {
  spec: PrintSpec;
  design: CoverDesign;
  fonts: FontOption[];
  images: Record<string, ImageRef>;
  side?: PieceSide;
  pxPerMm: number;
  crop?: "print" | "trim";
  showGuides?: boolean;
  canvas?: HTMLCanvasElement;
}): Promise<HTMLCanvasElement> {
  const side = input.side ?? "front";
  const fontIds =
    side === "front"
      ? [...new Set(input.design.textBoxes.map((b) => b.fontId))]
      : [];
  await Promise.all(
    fontIds.map((id) => {
      const option = input.fonts.find((f) => f.id === id);
      return option ? loadPrintFont(option).catch(() => null) : null;
    }),
  );
  const canvasImages: CanvasImages = {};
  await Promise.all(
    designImageKeys(input.design).map(async (key) => {
      const ref = input.images[key];
      if (!ref) return;
      canvasImages[key] = await loadImage(ref.url).catch(() => undefined);
    }),
  );
  return renderCoverToCanvas({
    ...input,
    side,
    fontFor: getLoadedPrintFont,
    images: canvasImages,
  });
}
