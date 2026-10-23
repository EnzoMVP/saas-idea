"use client";
// STUB — substituído pelo módulo do editor. Implementa o contrato (contract.ts) do jeito mais simples possível
// para a loja pública funcionar em desenvolvimento. Não investir aqui.
import {
  coverFitRect,
  effectiveDpi,
  LOW_DPI_THRESHOLD,
  pieceGeometry,
} from "@capaki/print-engine";
import { useEffect, useRef, useState } from "react";
import type {
  CoverEditorProps,
  CoverPreview2DProps,
  EditorWarning,
} from "./contract";

export type * from "./contract";

export function CoverPreview2D({
  spec,
  design,
  fonts,
  images,
  side = "front",
  width,
  className,
}: CoverPreview2DProps) {
  const geo = pieceGeometry(spec, side);
  const box = geo.printBox;
  const k = width / box.width;
  const bg =
    side === "back"
      ? design.backCover.kind === "same_as_front"
        ? design.background
        : design.backCover
      : design.background;
  let imageEl: React.ReactNode = null;
  let color = "#ffffff";
  if (bg.kind === "solid") color = bg.colorHex;
  else {
    const ref = images[bg.kind === "upload" ? bg.uploadId : bg.artId];
    if (ref) {
      const r = coverFitRect(bg.pixelSize, box, bg.adjust);
      imageEl = (
        // biome-ignore lint/performance/noImgElement: stub
        <img
          src={ref.url}
          alt=""
          draggable={false}
          style={{
            position: "absolute",
            left: r.x * k,
            top: r.y * k,
            width: r.width * k,
            height: r.height * k,
            maxWidth: "none",
          }}
        />
      );
    }
  }
  return (
    <div
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        width,
        height: box.height * k,
        background: color,
      }}
    >
      {imageEl}
      {side === "front" &&
        design.textBoxes.map((t) => (
          <div
            key={t.id}
            style={{
              position: "absolute",
              left: t.x * k,
              top: t.y * k,
              width: t.width * k,
              fontSize: t.fontSize * k,
              lineHeight: 1.2,
              color: t.colorHex,
              textAlign: t.align,
              whiteSpace: "nowrap",
              overflow: "hidden",
              fontFamily: `"${fonts.find((f) => f.id === t.fontId)?.family ?? "sans-serif"}", cursive`,
              background: t.plate?.enabled
                ? `color-mix(in srgb, ${t.plate.colorHex} ${t.plate.opacity * 100}%, transparent)`
                : undefined,
              borderRadius: t.plate?.enabled ? t.plate.radius * k : undefined,
            }}
          >
            {t.text}
          </div>
        ))}
    </div>
  );
}

export function CoverEditor({
  spec,
  value,
  onChange,
  fonts,
  images,
  allowBackgroundUpload,
  onUploadBackground,
  onWarningsChange,
  className,
}: CoverEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bg = value.background;
  const geo = pieceGeometry(spec, "front");
  const dpi =
    bg.kind === "solid"
      ? null
      : Math.round(
          effectiveDpi(
            bg.pixelSize,
            coverFitRect(bg.pixelSize, geo.printBox, bg.adjust),
          ),
        );
  const warningsKey = dpi !== null && dpi < LOW_DPI_THRESHOLD ? dpi : -1;
  useEffect(() => {
    const ws: EditorWarning[] =
      warningsKey >= 0 ? [{ kind: "low_dpi", dpi: warningsKey }] : [];
    onWarningsChange?.(ws);
  }, [warningsKey, onWarningsChange]);

  return (
    <div className={className} data-testid="cover-editor-stub">
      <div ref={ref} className="mx-auto w-full max-w-[420px] shadow-lg">
        <CoverPreview2D
          spec={spec}
          design={value}
          fonts={fonts}
          images={images}
          width={w}
        />
      </div>
      <div className="mt-3 space-y-2">
        {allowBackgroundUpload && onUploadBackground && (
          <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed p-3 text-sm">
            {busy ? "Enviando imagem…" : "Escolher imagem de fundo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/heic,image/heif"
              className="sr-only"
              data-testid="background-upload"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setBusy(true);
                try {
                  const r = await onUploadBackground(file);
                  onChange({
                    ...value,
                    background: {
                      kind: "upload",
                      uploadId: r.uploadId,
                      pixelSize: r.image.pixelSize,
                    },
                  });
                } catch {
                  // a tela que chama já mostra o erro
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
        )}
        {value.textBoxes.map((t, i) => (
          <input
            key={t.id}
            aria-label={`Texto ${i + 1}`}
            className="h-11 w-full rounded-lg border px-3 text-base"
            value={t.text}
            maxLength={60}
            onChange={(e) =>
              onChange({
                ...value,
                textBoxes: value.textBoxes.map((x) =>
                  x.id === t.id ? { ...x, text: e.target.value } : x,
                ),
              })
            }
          />
        ))}
      </div>
    </div>
  );
}
