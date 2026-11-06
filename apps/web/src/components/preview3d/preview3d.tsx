"use client";
// Prévia 3D: decide entre a cena WebGL (carregada sob demanda) e o 2D (sem WebGL, aparelho fraco ou erro).

import { cn } from "cn";
import { BookOpen, BookOpenText, Rotate3d, X } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useState } from "react";
import type { Preview3DProps } from "@/components/editor/contract";
import { CoverPreview2D } from "@/components/editor/cover-preview-2d";
import { productWords } from "@/components/editor/product-words";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { nextStep } from "./book-geometry";

const Scene = dynamic(() => import("./scene"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-2xl" />,
});

type Support = "checking" | "webgl" | "fallback";

/** WebGL disponível e aparelho com fôlego mínimo. */
export function detect3DSupport(): Exclude<Support, "checking"> {
  if (typeof window === "undefined") return "fallback";
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.hardwareConcurrency ?? 4) <= 2) return "fallback";
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 2) return "fallback";
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return "fallback";
    (gl as WebGLRenderingContext)
      .getExtension("WEBGL_lose_context")
      ?.loseContext();
    return "webgl";
  } catch {
    return "fallback";
  }
}

class ErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Fallback2D(props: Preview3DProps) {
  const [side, setSide] = useState<"front" | "back">("front");
  const design = props.backCover
    ? { ...props.design, backCover: props.backCover }
    : props.design;
  return (
    <div
      className="flex size-full flex-col items-center justify-center gap-3 p-4"
      data-testid="preview3d-fallback"
    >
      <CoverPreview2D
        spec={props.spec}
        design={design}
        fonts={props.fonts}
        images={props.images}
        side={side}
        width={Math.min(260, props.spec.trimWidth * 1.4)}
        className="shadow-lg"
      />
      <div className="flex gap-1 rounded-full bg-muted p-1 text-xs">
        {(["front", "back"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSide(s)}
            className={cn(
              "h-8 rounded-full px-3 font-medium",
              side === s ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {s === "front" ? "Capa" : "Contracapa"}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Preview3D(props: Preview3DProps & { forceFallback?: boolean }) {
  const [support, setSupport] = useState<Support>("checking");
  // 0 fechado, 1 capa aberta, 1 + k com k folhas especiais viradas.
  const [rawStep, setStep] = useState(0);
  const [maxPx, setMaxPx] = useState(1024);

  useEffect(() => {
    setSupport(props.forceFallback ? "fallback" : detect3DSupport());
    setMaxPx(window.matchMedia("(min-width: 768px)").matches ? 2048 : 1024);
  }, [props.forceFallback]);

  const layers = props.insideLayers?.length ?? 0;
  // A cliente pode tirar uma opção com o livro aberto: o passo nunca passa do último.
  const step = Math.min(rawStep, layers + 1);
  const last = step === layers + 1;
  const advance = () => setStep(nextStep(step, layers));
  const label =
    step === 0
      ? productWords(props.productKind).open
      : last
        ? "Fechar"
        : "Virar página";

  const fallback = <Fallback2D {...props} />;
  return (
    <div
      className={cn(
        "relative aspect-square w-full overflow-hidden rounded-2xl bg-[#f6f2ee]",
        props.className,
      )}
      data-testid="preview3d"
      data-support={support}
      data-open={step > 0 || undefined}
      data-step={step}
    >
      {support === "checking" ? (
        <Skeleton className="size-full rounded-2xl" />
      ) : support === "fallback" ? (
        fallback
      ) : (
        <ErrorBoundary fallback={fallback}>
          <div className="size-full touch-none">
            <Scene
              {...props}
              step={step}
              onAdvance={advance}
              maxTexturePx={maxPx}
            />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-2">
            <span className="hidden items-center gap-1 rounded-full bg-background/85 px-2.5 py-1 text-[11px] text-muted-foreground shadow-sm sm:flex">
              <Rotate3d className="size-3.5" /> Arraste para girar
            </span>
            <Button
              size="sm"
              variant="secondary"
              className="pointer-events-auto h-9 rounded-full bg-background/90 px-3 shadow-sm"
              onClick={advance}
              data-testid="preview3d-toggle"
            >
              {step === 0 ? <BookOpen /> : last ? <X /> : <BookOpenText />}{" "}
              {label}
            </Button>
            {step > 0 && !last && (
              <Button
                size="sm"
                variant="secondary"
                className="pointer-events-auto size-9 rounded-full bg-background/90 p-0 shadow-sm"
                onClick={() => setStep(0)}
                aria-label="Fechar agenda"
                data-testid="preview3d-close"
              >
                <X />
              </Button>
            )}
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
}
