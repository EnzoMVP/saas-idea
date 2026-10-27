"use client";

// Enquadramento manual de um modelo num tamanho: arrastar (pan) e zoom, sempre cobrindo a peça inteira.
// Mesma geometria do editor e do PDF (@capaki/print-engine).
import {
  type BackgroundAdjust,
  clampBackgroundAdjust,
  coverFitRect,
  effectiveDpi,
  LOW_DPI_THRESHOLD,
  type PrintSpec,
  pieceGeometry,
  type Size,
} from "@capaki/print-engine";
import { cn } from "cn";
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveAdjust } from "@/app/painel/capas/actions";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

const DEFAULT: BackgroundAdjust = { zoom: 1, offsetX: 0, offsetY: 0 };

export function CropAdjuster({
  designId,
  sizeId,
  spec,
  imageUrl,
  pixelSize,
  initial,
  onSaved,
}: {
  designId: string;
  sizeId: string;
  spec: PrintSpec;
  imageUrl: string;
  pixelSize: Size;
  initial: BackgroundAdjust | undefined;
  onSaved?: (adjust: BackgroundAdjust | null) => void;
}) {
  const geo = pieceGeometry(spec, "front");
  const box = geo.printBox;
  const [adjust, setAdjust] = useState<BackgroundAdjust>(
    clampBackgroundAdjust(pixelSize, box, initial ?? DEFAULT),
  );
  const [saved, setSaved] = useState(adjust);
  const [pending, startTransition] = useTransition();
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; start: BackgroundAdjust } | null>(
    null,
  );

  const rect = coverFitRect(pixelSize, box, adjust);
  const dpi = Math.floor(effectiveDpi(pixelSize, rect));
  const low = dpi < LOW_DPI_THRESHOLD;
  const pct = (mm: number, of: number) => `${(mm / of) * 100}%`;
  const changed =
    adjust.zoom !== saved.zoom ||
    adjust.offsetX !== saved.offsetX ||
    adjust.offsetY !== saved.offsetY;

  const mmPerPx = () => box.width / (frame.current?.clientWidth || 1);
  const set = (next: BackgroundAdjust) =>
    setAdjust(clampBackgroundAdjust(pixelSize, box, next));

  const save = (value: BackgroundAdjust | null) =>
    startTransition(async () => {
      const r = await saveAdjust({ designId, sizeId, adjust: value });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      const next = value ?? DEFAULT;
      setAdjust(clampBackgroundAdjust(pixelSize, box, next));
      setSaved(clampBackgroundAdjust(pixelSize, box, next));
      toast.success(value ? "Enquadramento salvo" : "Voltou ao automático");
      onSaved?.(value);
    });

  return (
    <div className="space-y-3">
      <div
        ref={frame}
        role="application"
        aria-label="Arraste para enquadrar a capa"
        className="relative mx-auto w-full max-w-72 cursor-grab touch-none overflow-hidden rounded-md bg-muted shadow-sm select-none active:cursor-grabbing"
        style={{ aspectRatio: `${box.width} / ${box.height}` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, start: adjust };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const k = mmPerPx();
          set({
            ...d.start,
            offsetX: d.start.offsetX + (e.clientX - d.x) * k,
            offsetY: d.start.offsetY + (e.clientY - d.y) * k,
          });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: posicionamento em mm exige img absoluta */}
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none"
          style={{
            left: pct(rect.x - box.x, box.width),
            top: pct(rect.y - box.y, box.height),
            width: pct(rect.width, box.width),
            height: pct(rect.height, box.height),
          }}
        />
        {/* Área que sai no corte (sangria/dobra) e área do arame, como no editor. */}
        <div
          className="pointer-events-none absolute border border-dashed border-white/90 shadow-[0_0_0_999px_rgba(0,0,0,0.28)]"
          style={{
            left: pct(geo.trimBox.x, box.width),
            top: pct(geo.trimBox.y, box.height),
            width: pct(geo.trimBox.width, box.width),
            height: pct(geo.trimBox.height, box.height),
          }}
        />
        <div
          className="pointer-events-none absolute bg-white/25"
          style={{
            left: pct(geo.bindingBox.x, box.width),
            top: pct(geo.bindingBox.y, box.height),
            width: pct(geo.bindingBox.width, box.width),
            height: pct(geo.bindingBox.height, box.height),
          }}
        />
      </div>

      <div className="mx-auto flex max-w-72 items-center gap-3">
        <span className="text-xs text-muted-foreground">Zoom</span>
        <Slider
          min={1}
          max={3}
          step={0.01}
          value={[adjust.zoom]}
          onValueChange={(v) => {
            const zoom = Array.isArray(v) ? (v[0] ?? 1) : v;
            set({ ...adjust, zoom });
          }}
          aria-label="Zoom"
        />
      </div>

      <p
        className={cn(
          "mx-auto flex max-w-72 items-center justify-center gap-1.5 text-center text-sm",
          low ? "text-amber-700" : "text-muted-foreground",
        )}
      >
        {low && <AlertTriangleIcon className="size-4" />}
        {dpi} DPI {low ? "— pode sair com pouca nitidez" : "efetivos"}
      </p>

      <div className="mx-auto flex max-w-72 gap-2">
        <Button
          variant="outline"
          className="h-10 flex-1"
          disabled={pending || (!initial && !changed && adjust.zoom === 1)}
          onClick={() => save(null)}
        >
          <RotateCcwIcon /> Automático
        </Button>
        <Button
          className="h-10 flex-1"
          disabled={pending || !changed}
          onClick={() => save(adjust)}
        >
          Salvar
        </Button>
      </div>
    </div>
  );
}
