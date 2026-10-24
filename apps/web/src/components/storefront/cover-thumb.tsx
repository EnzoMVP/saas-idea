"use client";
// Miniatura 2D de uma capa (carrinho, acompanhamento). Carrega o módulo do editor só no navegador.
import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import dynamic from "next/dynamic";
import type { FontOption, ImageRef } from "@/components/editor/contract";
import { pieceAspect } from "@/lib/storefront/design";
import { cn } from "@/lib/utils";

const CoverPreview2D = dynamic(
  () => import("@/components/editor").then((m) => m.CoverPreview2D),
  { ssr: false },
);

export function CoverThumb({
  spec,
  design,
  images,
  fonts,
  width,
  className,
}: {
  spec: PrintSpec;
  design: CoverDesign;
  images: Record<string, ImageRef>;
  fonts: FontOption[];
  width: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-md bg-muted shadow-[3px_4px_10px_-4px_rgba(0,0,0,.35)]",
        className,
      )}
      style={{ width, aspectRatio: pieceAspect(spec) }}
    >
      <CoverPreview2D
        spec={spec}
        design={design}
        images={images}
        fonts={fonts}
        width={width}
      />
    </div>
  );
}
