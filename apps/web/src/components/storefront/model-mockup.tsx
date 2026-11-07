"use client";
// Mini 3D de um modelo pronto (cards da loja e do painel): a capa com os textos do modelo (mesmo desenho
// da prévia 2D), o bloco de folhas e o arame na lateral da encadernação, em leve perspectiva. Leve: sem
// WebGL; só desenha quando o card aparece na tela (antes mostra a miniatura da capa).
import type { CoverDesign } from "@capaki/print-engine";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { CoverPreview2D, type FontOption } from "@/components/editor";
import { DEFAULT_WIRE_COLOR } from "@/lib/storefront/design";
import type { DesignMockupView } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/** Largura (px CSS) em que a capa é desenhada; o card escala por CSS. */
const RENDER_WIDTH = 260;

export function ModelMockup({
  mockup,
  fonts,
  thumbUrl,
  className,
}: {
  mockup: DesignMockupView;
  fonts: FontOption[];
  /** Miniatura da capa enquanto o desenho não fica pronto. */
  thumbUrl?: string;
  className?: string;
}) {
  const { spec } = mockup;
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [imageReady, setImageReady] = useState(false);

  // Baixa a capa antes de trocar a miniatura pelo desenho (sem "piscar" um fundo vazio).
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const img = new window.Image();
    img.onload = img.onerror = () => alive && setImageReady(true);
    img.src = mockup.image.url;
    return () => {
      alive = false;
    };
  }, [visible, mockup.image.url]);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  const design = useMemo<CoverDesign>(
    () => ({
      background: {
        kind: "art",
        artId: mockup.artId,
        pixelSize: mockup.image.pixelSize,
        ...(mockup.adjust ? { adjust: mockup.adjust } : {}),
      },
      textBoxes: mockup.textBoxes,
      backCover: { kind: "same_as_front" },
    }),
    [mockup],
  );
  const images = useMemo(
    () => ({ [mockup.artId]: mockup.image }),
    [mockup.artId, mockup.image],
  );

  const aspect = spec.trimWidth / spec.trimHeight;
  const top = spec.bindingSide === "top";
  const wireColor = mockup.wireHex ?? DEFAULT_WIRE_COLOR;

  return (
    <div
      ref={ref}
      className={cn(
        "relative flex items-center justify-center [perspective:900px]",
        className,
      )}
    >
      {/* sombra no "chão" */}
      <div
        aria-hidden
        className="absolute bottom-[4%] left-1/2 h-[7%] w-[70%] -translate-x-1/2 rounded-[50%] bg-black/25 blur-md"
      />
      <div
        className="relative transition-transform duration-500 ease-out [transform-style:preserve-3d] [transform:rotateY(-16deg)_rotateX(5deg)] group-hover:[transform:rotateY(-6deg)_rotateX(2deg)]"
        style={
          aspect >= 1
            ? { width: "84%", aspectRatio: aspect }
            : { height: "84%", aspectRatio: aspect }
        }
      >
        {/* bloco de folhas atrás da capa */}
        <div
          aria-hidden
          className="absolute inset-0 translate-x-[4%] translate-y-[2.5%] rounded-[3px] bg-[repeating-linear-gradient(90deg,#fff_0_2px,#ece7e2_2px_3px)] shadow-[0_10px_20px_-10px_rgba(0,0,0,.45)]"
        />
        <div className="absolute inset-0 overflow-hidden rounded-[3px] bg-muted shadow-[2px_6px_14px_-4px_rgba(0,0,0,.35)]">
          {visible && imageReady ? (
            <CoverPreview2D
              spec={spec}
              design={design}
              fonts={fonts}
              images={images}
              width={RENDER_WIDTH}
              className="!h-full !w-full rounded-none shadow-none"
            />
          ) : thumbUrl ? (
            <Image
              src={thumbUrl}
              alt=""
              fill
              unoptimized
              sizes="40vw"
              className="object-cover"
            />
          ) : null}
          {/* brilho suave da capa */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/0 to-white/25"
          />
        </div>
        <WireCoil
          spec={spec}
          color={wireColor}
          style={mockup.wire?.style ?? "wire_o"}
          pitchPerInch={mockup.wire?.pitchPerInch ?? 3}
          diameterMm={mockup.wire?.diameterMm ?? 12.7}
          top={top}
        />
      </div>
    </div>
  );
}

/** Arame desenhado em mm, sobre a borda da encadernação (esquerda ou topo). */
function WireCoil({
  spec,
  color,
  style,
  pitchPerInch,
  diameterMm,
  top,
}: {
  spec: DesignMockupView["spec"];
  color: string;
  style: "wire_o" | "spiral";
  pitchPerInch: number;
  diameterMm: number;
  top: boolean;
}) {
  const length = top ? spec.trimWidth : spec.trimHeight;
  const across = top ? spec.trimHeight : spec.trimWidth;
  // Passo real, mas com laços maiores em capas pequenas para continuar legível na miniatura.
  const pitch = Math.max(25.4 / pitchPerInch, length / 28);
  const count = Math.max(4, Math.floor((length - pitch) / pitch));
  const start = (length - (count - 1) * pitch) / 2;
  const reach = Math.min(Math.max(diameterMm * 0.55, across * 0.05), 9);
  const hole = Math.min(Math.max(spec.bindingZone * 0.35, 3), 7);
  const stroke = Math.max(length / 170, 0.9);
  const gap = stroke * 1.25;
  const loops = Array.from({ length: count }, (_, i) => start + i * pitch);
  // Wire-o: cada laço é um "grampo" (dois fios do furo até além da borda, unidos numa curva).
  const hairpin = (y: number) =>
    `M ${hole} ${y - gap} L ${-reach + gap} ${y - gap} A ${gap} ${gap} 0 0 0 ${-reach + gap} ${y + gap} L ${hole} ${y + gap}`;
  // Espiral: um fio inclinado por passo.
  const coil = (y: number) =>
    `M ${hole} ${y - pitch * 0.18} C ${hole * 0.2} ${y - pitch * 0.3}, ${-reach} ${y - pitch * 0.1}, ${-reach * 0.85} ${y + pitch * 0.3}`;

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-visible"
      viewBox={`0 0 ${spec.trimWidth} ${spec.trimHeight}`}
      preserveAspectRatio="none"
      width="100%"
      height="100%"
    >
      <g transform={top ? "matrix(0 1 1 0 0 0)" : undefined}>
        {loops.map((y) => (
          <circle
            key={`f${y}`}
            cx={hole}
            cy={y}
            r={gap * 1.15}
            fill="rgba(60,40,30,.55)"
          />
        ))}
        {loops.map((y) => {
          const d = style === "wire_o" ? hairpin(y) : coil(y);
          return (
            <g key={y}>
              {/* sombra do fio sobre a capa */}
              <path
                d={d}
                transform={`translate(${stroke * 0.5} ${stroke * 0.6})`}
                stroke="rgba(0,0,0,.25)"
                strokeWidth={stroke}
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={d}
                stroke={color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              {/* brilho do metal */}
              <path
                d={d}
                stroke="rgba(255,255,255,.5)"
                strokeWidth={stroke * 0.35}
                strokeLinecap="round"
                fill="none"
                transform={`translate(${-stroke * 0.15} ${-stroke * 0.2})`}
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
