"use client";
// STUB — substituído pelo módulo do editor (prévia 3D com three/R3F). Só uma capa inclinada com o arame colorido.
import { useEffect, useRef, useState } from "react";
import { CoverPreview2D } from "@/components/editor";
import type { Preview3DProps } from "@/components/editor/contract";

export function Preview3D({
  spec,
  design,
  fonts,
  images,
  wireColorHex,
  className,
}: Preview3DProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(260);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setW(Math.min(320, el.clientWidth * 0.7)),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={className}
      data-testid="preview3d-stub"
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        perspective: 900,
        padding: 24,
      }}
    >
      <div
        style={{
          position: "relative",
          transform: "rotateY(-18deg) rotateX(4deg)",
          boxShadow: "18px 22px 40px rgba(0,0,0,.25)",
        }}
      >
        <CoverPreview2D
          spec={spec}
          design={design}
          fonts={fonts}
          images={images}
          width={w}
        />
        <div
          style={{
            position: "absolute",
            left: 4,
            top: 0,
            bottom: 0,
            width: 8,
            backgroundImage: `repeating-linear-gradient(180deg, ${wireColorHex} 0 5px, transparent 5px 9px)`,
          }}
        />
      </div>
    </div>
  );
}
