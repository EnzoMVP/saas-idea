"use client";

import { cn } from "cn";
import {
  AlertTriangleIcon,
  CheckIcon,
  ImageOffIcon,
  Loader2Icon,
} from "lucide-react";
import Link from "next/link";
import type { LibraryArt } from "@/lib/catalog/library";

export function ArtCard({
  art,
  selecting,
  selected,
  onToggle,
}: {
  art: LibraryArt;
  selecting: boolean;
  selected: boolean;
  onToggle: () => void;
}) {
  const body = (
    <>
      <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/5">
        {art.thumbUrl ? (
          // biome-ignore lint/performance/noImgElement: miniatura já otimizada e servida pela rota /m com cache longo
          <img
            src={art.thumbUrl}
            alt={art.fileName}
            loading="lazy"
            decoding="async"
            className={cn(
              "size-full object-cover transition",
              selected && "scale-95 rounded-lg",
            )}
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted-foreground">
            {art.status === "failed" ? (
              <ImageOffIcon className="size-6 text-destructive" />
            ) : (
              <Loader2Icon className="size-6 animate-spin" />
            )}
            <span>
              {art.status === "failed"
                ? "Não deu certo"
                : art.status === "uploading"
                  ? "Enviando…"
                  : "Preparando…"}
            </span>
          </div>
        )}
        {(art.lowDpiSizeIds.length > 0 || art.qualityNotes.length > 0) && (
          <span
            title={art.qualityNotes.join(" ") || undefined}
            className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 shadow-sm"
          >
            <AlertTriangleIcon className="size-3" />
            {art.lowDpiSizeIds.length > 0 ? "DPI baixo" : "Qualidade"}
          </span>
        )}
        {art.status === "failed" && art.thumbUrl === null && (
          <span className="absolute inset-x-1.5 bottom-1.5 line-clamp-2 rounded-md bg-destructive/10 px-1.5 py-1 text-[11px] text-destructive">
            {art.error}
          </span>
        )}
        {selecting && (
          <span
            className={cn(
              "absolute top-2 left-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-black/20 shadow",
              selected && "border-primary bg-primary text-primary-foreground",
            )}
          >
            {selected && <CheckIcon className="size-4" />}
          </span>
        )}
      </div>
      <p className="mt-1.5 truncate text-xs text-muted-foreground">
        {art.fileName}
      </p>
    </>
  );

  if (selecting)
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        className="block w-full text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 rounded-xl"
      >
        {body}
      </button>
    );
  return (
    <Link
      href={`/painel/capas/${art.id}`}
      className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {body}
    </Link>
  );
}
