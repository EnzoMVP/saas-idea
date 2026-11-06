"use client";
import { Check, Loader2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { loadCoverChoices } from "@/app/[slug]/[productId]/personalizar/actions";
import { Button } from "@/components/ui/button";
import type { CoverChoiceView } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/**
 * "Faça você mesmo": todas as capas da loja para este produto, para a cliente usar como fundo (a outra
 * escolha é enviar a própria foto, no editor). Nada aparece se a loja ainda não tem capas.
 */
export function DiyCoverPicker({
  storeSlug,
  productId,
  theme,
  aspect,
  selectedArtId,
  onPick,
}: {
  storeSlug: string;
  productId: string;
  /** Aberto a partir de uma categoria: começa pelas capas dela (dá para ver todas). */
  theme: { id: string; name: string } | null;
  /** largura / altura da peça (proporção da miniatura). */
  aspect: number;
  selectedArtId: string | null;
  onPick: (cover: CoverChoiceView) => void;
}) {
  const [covers, setCovers] = useState<CoverChoiceView[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const [themeId, setThemeId] = useState(theme?.id ?? null);

  function load(offset: number, tid = themeId) {
    setFailed(false);
    start(async () => {
      try {
        const r = await loadCoverChoices(storeSlug, productId, tid, offset);
        setCovers((c) => [...(offset === 0 ? [] : (c ?? [])), ...r.covers]);
        setNext(r.nextOffset);
      } catch {
        setFailed(true);
        setCovers((c) => c ?? []);
      }
    });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: carrega a primeira página uma vez por produto
  useEffect(() => {
    load(0);
  }, [storeSlug, productId]);

  if (covers === null) {
    return (
      <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando capas da loja…
      </p>
    );
  }
  if (covers.length === 0 && !failed && !theme) return null;

  return (
    <div data-testid="diy-cover-picker">
      <p className="mb-2.5 text-sm text-muted-foreground">
        {themeId && theme
          ? `Capas de ${theme.name}: escolha uma ou envie a sua foto no editor.`
          : "Escolha uma capa da loja ou envie a sua foto no editor."}
      </p>
      {theme && (
        <div className="mb-3 flex gap-2">
          {[
            { id: theme.id, label: theme.name },
            { id: null, label: "Todas as capas" },
          ].map((t) => (
            <button
              key={t.id ?? "all"}
              type="button"
              aria-pressed={themeId === t.id}
              onClick={() => {
                if (themeId === t.id) return;
                setThemeId(t.id);
                setCovers(null);
                load(0, t.id);
              }}
              className={cn(
                "h-9 rounded-full px-3.5 text-sm font-medium transition active:scale-95",
                themeId === t.id
                  ? "bg-foreground text-background"
                  : "bg-background ring-1 ring-foreground/10",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
        {covers.map((c) => {
          const selected = c.artId === selectedArtId;
          return (
            <button
              key={c.artId}
              type="button"
              aria-pressed={selected}
              aria-label={`Usar a capa ${c.name}`}
              onClick={() => onPick(c)}
              className={cn(
                "relative overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10 transition active:scale-[0.97]",
                selected && "ring-3 ring-primary",
              )}
              style={{ aspectRatio: aspect }}
            >
              <Image
                src={c.thumbUrl}
                alt=""
                fill
                unoptimized
                loading="lazy"
                sizes="(min-width: 1024px) 120px, 30vw"
                className="object-cover"
              />
              {selected && (
                <span className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                  <Check className="size-4" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {failed && (
        <p className="mt-2 text-sm text-destructive">
          Não foi possível carregar as capas.
        </p>
      )}
      {(next !== null || failed) && (
        <Button
          variant="outline"
          className="mt-3 h-11 w-full rounded-xl"
          disabled={pending}
          onClick={() => load(failed ? covers.length : (next ?? 0))}
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {failed ? "Tentar de novo" : "Ver mais capas"}
        </Button>
      )}
    </div>
  );
}
