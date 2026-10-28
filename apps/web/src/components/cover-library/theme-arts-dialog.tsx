"use client";
// Escolher as capas de um tema a partir da biblioteca: toca para marcar/desmarcar e salva tudo de uma vez.
import { cn } from "cn";
import { CheckIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { setThemeArts } from "@/app/painel/capas/actions";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LibraryArt, LibraryTheme } from "@/lib/catalog/library";

type Filter = "all" | "no_theme" | "in_theme";

export function ThemeArtsDialog({
  theme,
  arts,
  onOpenChange,
}: {
  theme: LibraryTheme;
  /** Capas (frente) da biblioteca. */
  arts: LibraryArt[];
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const ready = useMemo(
    () => arts.filter((a) => a.usage === "cover" && a.status === "ready"),
    [arts],
  );
  const [picked, setPicked] = useState<Set<string>>(
    () =>
      new Set(
        ready.filter((a) => a.themeIds.includes(theme.id)).map((a) => a.id),
      ),
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const visible = ready.filter((a) => {
    if (query && !a.fileName.toLowerCase().includes(query.toLowerCase()))
      return false;
    if (filter === "no_theme") return a.themeIds.length === 0;
    if (filter === "in_theme") return picked.has(a.id);
    return true;
  });
  const allVisiblePicked =
    visible.length > 0 && visible.every((a) => picked.has(a.id));

  function toggle(id: string) {
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleVisible() {
    setPicked((s) => {
      const next = new Set(s);
      for (const a of visible) {
        if (allVisiblePicked) next.delete(a.id);
        else next.add(a.id);
      }
      return next;
    });
  }

  function save() {
    startTransition(async () => {
      const r = await setThemeArts({ themeId: theme.id, artIds: [...picked] });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(
        `${picked.size} ${picked.size === 1 ? "capa" : "capas"} em “${theme.name}”`,
      );
      router.refresh();
      onOpenChange(false);
    });
  }

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Todas" },
    { id: "no_theme", label: "Sem tema" },
    { id: "in_theme", label: "Neste tema" },
  ];

  return (
    <PanelDialog
      open
      onOpenChange={onOpenChange}
      wide
      title={`Capas do tema “${theme.name}”`}
      description="Toque nas capas para colocar ou tirar deste tema. Uma capa pode estar em vários temas."
      footer={
        <>
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            className="h-11 rounded-xl font-semibold"
            onClick={save}
            disabled={pending}
          >
            {pending
              ? "Salvando..."
              : `Salvar (${picked.size} ${picked.size === 1 ? "capa" : "capas"})`}
          </Button>
        </>
      }
    >
      {ready.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Você ainda não tem capas prontas. Envie capas em “Enviar” e volte
          aqui.
        </p>
      ) : (
        <div className="grid gap-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar pelo nome do arquivo"
              aria-label="Buscar capa"
              className="h-11 pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "h-9 rounded-full border px-3 text-sm",
                  filter === f.id
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "text-muted-foreground",
                )}
              >
                {f.label}
              </button>
            ))}
            <button
              type="button"
              onClick={toggleVisible}
              disabled={visible.length === 0}
              className="ml-auto h-9 px-2 text-sm font-medium text-primary disabled:opacity-50"
            >
              {allVisiblePicked ? "Desmarcar estas" : "Marcar todas estas"}
            </button>
          </div>
          {visible.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Nenhuma capa aqui.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {visible.map((art) => {
                const on = picked.has(art.id);
                return (
                  <li key={art.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={art.fileName}
                      title={art.fileName}
                      onClick={() => toggle(art.id)}
                      className={cn(
                        "relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/10 transition active:scale-95",
                        on && "ring-3 ring-primary",
                      )}
                    >
                      {art.thumbUrl ? (
                        // biome-ignore lint/performance/noImgElement: miniatura assinada
                        <img
                          src={art.thumbUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : null}
                      <span
                        className={cn(
                          "absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full border-2 border-white shadow",
                          on
                            ? "bg-primary text-primary-foreground"
                            : "bg-black/25",
                        )}
                      >
                        {on ? <CheckIcon className="size-4" /> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </PanelDialog>
  );
}
