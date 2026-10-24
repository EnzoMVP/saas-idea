"use client";
// Prévia estática (canvas 2D) da frente ou da contracapa: miniaturas, carrinho, pedidos e fallback do 3D.

import { pieceSize } from "@capaki/print-engine";
import { cn } from "cn";
import { useEffect, useMemo, useRef } from "react";
import type { CoverPreview2DProps } from "./contract";
import { useImages } from "./images";
import { buildCoverModel } from "./model";
import { designImageKeys, drawCoverModel } from "./render";
import { usePrintFonts } from "./use-print-fonts";

export function CoverPreview2D({
  spec,
  design,
  fonts,
  images,
  side = "front",
  width,
  showGuides = false,
  className,
  crop,
}: CoverPreview2DProps & {
  /** Padrão: "trim" sem guias (como fica depois do corte); "print" com guias. */
  crop?: "print" | "trim";
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = crop ?? (showGuides ? "print" : "trim");
  const fontIds = side === "front" ? design.textBoxes.map((b) => b.fontId) : [];
  const { fontFor, loading } = usePrintFonts(fonts, fontIds);
  const loaded = useImages(images, designImageKeys(design));
  const model = useMemo(
    () => buildCoverModel(spec, design, side, fontFor),
    [spec, design, side, fontFor],
  );
  const size =
    view === "trim"
      ? { width: spec.trimWidth, height: spec.trimHeight }
      : pieceSize(spec);
  const pxPerMm = width / size.width;
  const height = Math.round(size.height * pxPerMm);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCoverModel(ctx, model, loaded, {
      pxPerMm: pxPerMm * dpr,
      crop: view,
      showGuides,
      spec,
    });
  }, [model, loaded, pxPerMm, width, height, view, showGuides, spec]);

  return (
    <canvas
      ref={canvasRef}
      data-loading={loading || undefined}
      aria-label={side === "front" ? "Prévia da capa" : "Prévia da contracapa"}
      role="img"
      className={cn("block rounded-sm shadow-sm", className)}
      style={{ width, height }}
    />
  );
}
