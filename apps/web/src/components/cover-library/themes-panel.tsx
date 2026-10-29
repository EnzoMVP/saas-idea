"use client";
// Aba "Temas": lista na ordem da loja. "Novo tema" e tocar num tema abrem o painel com nome + capas.

import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  PlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { reorderThemes } from "@/app/painel/capas/actions";
import { Button } from "@/components/ui/button";
import type { LibraryArt, LibraryTheme } from "@/lib/catalog/library";
import { ThemeDialog } from "./theme-dialog";

export function ThemesPanel({
  themes,
  arts,
}: {
  themes: LibraryTheme[];
  /** Capas da biblioteca, para escolher as de cada tema. */
  arts: LibraryArt[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [order, setOrder] = useState(themes);
  // Painel aberto: "new" = tema novo; ou o tema em edição.
  const [panel, setPanel] = useState<LibraryTheme | "new" | null>(null);

  // Lista nova do servidor (após criar/apagar) substitui a local.
  const [lastThemes, setLastThemes] = useState(themes);
  if (themes !== lastThemes) {
    setLastThemes(themes);
    setOrder(themes);
  }

  const covers = arts.filter((a) => a.usage === "cover");
  // Miniaturas das primeiras capas de cada tema (prévia na lista).
  const previews = (themeId: string) =>
    covers
      .filter((a) => a.themeIds.includes(themeId) && a.thumbUrl)
      .slice(0, 3);

  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    const [item] = next.splice(i, 1);
    if (!item) return;
    next.splice(i + d, 0, item);
    setOrder(next);
    startTransition(async () => {
      const r = await reorderThemes({ themeIds: next.map((t) => t.id) });
      if (r.ok) router.refresh();
      else toast.error(r.message);
    });
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
          Temas agrupam as capas na loja (ex.: Ursinhos, Flores, Escritório). A
          ordem aqui é a ordem que a cliente vê.
        </p>
        <Button className="h-11 rounded-xl" onClick={() => setPanel("new")}>
          <PlusIcon /> Novo tema
        </Button>
      </div>

      {order.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Nenhum tema ainda. Toque em “Novo tema”, dê um nome e escolha as
          capas.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {order.map((t, i) => {
            const thumbs = previews(t.id);
            return (
              <li key={t.id} className="flex min-h-16 items-center gap-1 pr-2">
                <button
                  type="button"
                  onClick={() => setPanel(t)}
                  aria-label={`Editar ${t.name}`}
                  className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-l-xl px-3 py-2 text-left hover:bg-muted/60"
                >
                  <span className="flex shrink-0 -space-x-3">
                    {thumbs.length === 0 ? (
                      <span className="h-11 w-8 rounded-md border-2 border-dashed border-muted-foreground/30" />
                    ) : (
                      thumbs.map((a) => (
                        // biome-ignore lint/performance/noImgElement: miniatura assinada
                        <img
                          key={a.id}
                          src={a.thumbUrl ?? ""}
                          alt=""
                          className="h-11 w-8 rounded-md border-2 border-background object-cover shadow-sm"
                        />
                      ))
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t.count} {t.count === 1 ? "capa" : "capas"}
                    </span>
                  </span>
                  <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
                </button>
                <Button
                  size="icon-lg"
                  variant="ghost"
                  aria-label={`Subir ${t.name}`}
                  disabled={i === 0 || pending}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  size="icon-lg"
                  variant="ghost"
                  aria-label={`Descer ${t.name}`}
                  disabled={i === order.length - 1 || pending}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDownIcon />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {panel ? (
        <ThemeDialog
          key={panel === "new" ? "new" : panel.id}
          theme={panel === "new" ? null : panel}
          arts={arts}
          onOpenChange={(open) => {
            if (!open) setPanel(null);
          }}
        />
      ) : null}
    </div>
  );
}
