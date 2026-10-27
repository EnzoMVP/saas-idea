"use client";

import { Check, ImageUp, Loader2, Move, RotateCcw } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MAX_ZOOM = 4;

/** Valor de um Slider de um só polegar. */
export function sliderNumber(v: number | readonly number[]): number {
  return typeof v === "number" ? v : (v[0] ?? 0);
}

/** Botão "Usar minha foto" com a confirmação obrigatória de direito de uso (spec §4.3). */
export function BackgroundUpload({
  onFile,
  uploading,
  error,
}: {
  onFile: (file: File) => void;
  uploading: boolean;
  error: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rights, setRights] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed p-3">
      <label
        htmlFor={id}
        className="flex items-start gap-2 text-sm leading-snug"
      >
        <Checkbox
          id={id}
          checked={rights}
          onCheckedChange={(v) => setRights(v === true)}
          className="mt-0.5"
        />
        Tenho direito de usar esta imagem
      </label>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
        className="hidden"
        data-testid="background-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      <Button
        variant="outline"
        size="lg"
        className="h-11"
        disabled={!rights || uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploading ? <Loader2 className="animate-spin" /> : <ImageUp />}
        {uploading ? "Enviando sua foto…" : "Usar minha foto como fundo"}
      </Button>
      <p className="text-xs text-muted-foreground">
        JPG, PNG ou HEIC, até 25 MB. Use a maior foto que tiver para sair
        nítida.
      </p>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Ajuste de enquadramento do fundo (zoom + arrastar no palco). */
export function BackgroundAdjustPanel({
  zoom,
  onZoom,
  onReset,
  onDone,
  upload,
}: {
  zoom: number;
  onZoom: (zoom: number) => void;
  onReset: () => void;
  onDone: () => void;
  upload?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4" data-testid="background-panel">
      <div className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm">
        <Move className="mt-0.5 size-4 shrink-0" />
        <span>
          Arraste a imagem para posicionar. Use dois dedos (ou a barra abaixo)
          para aproximar.
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted-foreground">Zoom</span>
        <Slider
          aria-label="Zoom da imagem"
          value={zoom}
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          onValueChange={(v) => onZoom(sliderNumber(v))}
          className="py-3"
        />
      </div>
      {upload}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" className="h-11" onClick={onReset}>
          <RotateCcw /> Centralizar
        </Button>
        <Button size="lg" className="h-11" onClick={onDone}>
          <Check /> Pronto
        </Button>
      </div>
    </div>
  );
}
