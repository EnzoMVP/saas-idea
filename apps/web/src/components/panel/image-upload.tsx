"use client";
// Envio de imagem pequena (avatar, banner, foto de opção): reduz no navegador e envia direto ao
// armazenamento com URL assinada. O servidor só grava a chave depois (onUploaded).
import { cn } from "cn";
import { ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  createImageUpload,
  type UploadTarget,
} from "@/lib/panel/upload-actions";

const MAX_INPUT_BYTES = 25 * 1024 * 1024;

async function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Reduz a imagem para caber em maxSide × maxSide e converte para WebP (ou JPEG se o navegador não souber). */
async function shrinkImage(file: File, maxSide: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = await toBlob(canvas, "image/webp", 0.85);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await toBlob(canvas, "image/jpeg", 0.88);
  if (!jpeg) throw new Error("encode");
  return jpeg;
}

export function ImageUpload({
  target,
  maxSide,
  previewUrl,
  onUploaded,
  onRemove,
  shape = "square",
  label = "Escolher imagem",
  emptyHint,
  className,
}: {
  target: UploadTarget;
  maxSide: number;
  previewUrl: string | null;
  /** Grava a chave no banco (Server Action). */
  onUploaded: (key: string) => Promise<void>;
  onRemove?: () => Promise<void>;
  shape?: "circle" | "square" | "banner";
  label?: string;
  emptyHint?: ReactNode;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = localUrl ?? previewUrl;

  async function onFile(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Escolha um arquivo de imagem.");
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      toast.error("Imagem muito grande (máximo 25 MB).");
      return;
    }
    setBusy(true);
    try {
      const blob = await shrinkImage(file, maxSide);
      const res = await createImageUpload(target, blob.type);
      if (!res.ok) throw new Error(res.error);
      const put = await fetch(res.url, {
        method: "PUT",
        body: blob,
        headers: { "content-type": blob.type },
      });
      if (!put.ok) throw new Error(`upload ${put.status}`);
      await onUploaded(res.key);
      setLocalUrl(URL.createObjectURL(blob));
      toast.success("Imagem salva!");
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error && !/^upload|canvas|encode/.test(err.message)
          ? err.message
          : "Não deu para enviar a imagem. Tente de novo.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    if (!onRemove) return;
    setBusy(true);
    try {
      await onRemove();
      setLocalUrl(null);
    } finally {
      setBusy(false);
    }
  }

  const frame = {
    circle: "size-24 rounded-full",
    square: "size-24 rounded-2xl",
    banner: "aspect-[3/1] w-full rounded-2xl",
  }[shape];

  return (
    <div
      className={cn(
        shape === "banner" ? "grid gap-2" : "flex items-center gap-4",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden border-2 border-dashed border-primary/30 bg-primary/5 text-primary transition hover:border-primary/60",
          shown && "border-solid border-transparent",
          frame,
        )}
        aria-label={label}
      >
        {shown ? (
          // biome-ignore lint/performance/noImgElement: URL assinada temporária do armazenamento privado
          <img src={shown} alt="" className="size-full object-cover" />
        ) : (
          <span className="grid justify-items-center gap-1 px-2 text-center text-xs font-medium">
            <ImagePlusIcon className="size-6" />
            {shape === "banner" ? emptyHint : null}
          </span>
        )}
        {busy ? (
          <span className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Loader2Icon className="size-6 animate-spin" />
          </span>
        ) : null}
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-xl"
          onClick={() => input.current?.click()}
          disabled={busy}
        >
          <ImagePlusIcon />
          {shown ? "Trocar" : label}
        </Button>
        {shown && onRemove ? (
          <Button
            type="button"
            variant="ghost"
            className="h-10 rounded-xl text-muted-foreground"
            onClick={remove}
            disabled={busy}
          >
            <Trash2Icon />
            Remover
          </Button>
        ) : null}
        {shape !== "banner" && emptyHint && !shown ? (
          <p className="w-full text-xs text-muted-foreground">{emptyHint}</p>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onFile(file);
        }}
      />
    </div>
  );
}
