"use client";
// Modelos prontos do produto (um por capa disponível). Cada um abre o editor de textos do modelo.
import { StarIcon, TypeIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ProductDesignCard } from "@/lib/catalog/library";

const PAGE = 24;

/** "ursinho-azul_02.png" → "Ursinho azul 02" (mesmo nome que a loja mostra). */
function prettyName(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
  const t = base.trim() || "Modelo";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function ProductDesigns({
  productId,
  designs,
}: {
  productId: string;
  designs: ProductDesignCard[];
}) {
  const [shown, setShown] = useState(PAGE);
  if (designs.length === 0)
    return (
      <div className="rounded-3xl bg-muted p-6 text-center text-sm text-muted-foreground">
        <p>Nenhum modelo pronto ainda. Cada capa da sua biblioteca vira um.</p>
        <Link
          href="/painel/capas/enviar"
          className="mt-2 inline-flex h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          Enviar capas
        </Link>
      </div>
    );

  return (
    <div className="grid gap-3">
      <ul
        className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6"
        data-testid="product-designs"
      >
        {designs.slice(0, shown).map((d) => {
          const name = prettyName(d.fileName);
          return (
            <li key={d.designId} className="min-w-0">
              <Link
                href={`/painel/capas/${d.artId}/modelos/${d.designId}?produto=${productId}`}
                className="group grid gap-1 rounded-xl p-1 hover:bg-muted"
              >
                <span className="relative block aspect-[3/4] overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/5">
                  {d.thumbUrl ? (
                    // biome-ignore lint/performance/noImgElement: miniatura já otimizada e servida pela rota /m com cache longo
                    <img
                      src={d.thumbUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition-transform group-hover:scale-[1.02]"
                    />
                  ) : null}
                  {d.featuredPosition !== null ? (
                    <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded-full bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold shadow-sm">
                      <StarIcon className="size-3 fill-amber-400 text-amber-500" />
                      Destaque
                    </span>
                  ) : null}
                  {d.ownLayout ? (
                    <span
                      className="absolute right-1 bottom-1 inline-flex items-center gap-0.5 rounded-full bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold shadow-sm"
                      title="Textos próprios deste modelo"
                    >
                      <TypeIcon className="size-3" />
                      Próprio
                    </span>
                  ) : null}
                  {!d.ready ? (
                    <span className="absolute inset-x-1 bottom-1 rounded bg-background/90 px-1 text-center text-[10px]">
                      Preparando…
                    </span>
                  ) : null}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {name}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {designs.length > shown ? (
        <Button
          variant="outline"
          className="h-11 justify-self-center px-6"
          onClick={() => setShown((n) => n + PAGE)}
        >
          Mostrar mais ({designs.length - shown})
        </Button>
      ) : null}
    </div>
  );
}
