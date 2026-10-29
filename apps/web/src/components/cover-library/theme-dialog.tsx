"use client";
// Painel do tema (novo ou editar): nome + capas da biblioteca (toca para pôr/tirar), salvos de uma vez.
import { cn } from "cn";
import { CheckIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteTheme, saveTheme } from "@/app/painel/capas/actions";
import { TextField } from "@/components/panel/form";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LibraryArt, LibraryTheme } from "@/lib/catalog/library";

type Filter = "all" | "no_theme" | "in_theme";

export function ThemeDialog({
  theme,
  arts,
  onOpenChange,
}: {
  /** null = tema novo. */
  theme: LibraryTheme | null;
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
        theme
          ? ready.filter((a) => a.themeIds.includes(theme.id)).map((a) => a.id)
          : [],
      ),
  );
  const [name, setName] = useState(theme?.name ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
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
    const n = name.trim();
    if (!n) {
      setNameError("Dê um nome ao tema.");
      return;
    }
    setNameError(null);
    startTransition(async () => {
      const r = await saveTheme({
        themeId: theme?.id ?? null,
        name: n,
        artIds: [...picked],
      });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(
        theme
          ? `Tema “${n}” salvo`
          : `Tema “${n}” criado com ${picked.size} ${picked.size === 1 ? "capa" : "capas"}`,
      );
      router.refresh();
      onOpenChange(false);
    });
  }

  function remove() {
    if (!theme) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    startTransition(async () => {
      const r = await deleteTheme({ themeId: theme.id });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success("Tema apagado. As capas continuam na biblioteca.");
      router.refresh();
      onOpenChange(false);
    });
  }

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Todas" },
    { id: "no_theme", label: "Sem tema" },
    { id: "in_theme", label: "Escolhidas" },
  ];

  return (
    <PanelDialog
      open
      onOpenChange={onOpenChange}
      wide
      title={theme ? "Editar tema" : "Novo tema"}
      description="Dê um nome e toque nas capas que entram no tema. Uma capa pode estar em vários temas."
      footer={
        <>
          {theme ? (
            <Button
              variant={confirmDelete ? "destructive" : "ghost"}
              className="h-11 rounded-xl sm:mr-auto"
              onClick={remove}
              disabled={pending}
            >
              {confirmDelete ? "Tocar de novo para apagar" : "Apagar tema"}
            </Button>
          ) : (
            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
          )}
          <Button
            className="h-11 rounded-xl font-semibold"
            onClick={save}
            disabled={pending}
          >
            {pending
              ? "Salvando..."
              : `${theme ? "Salvar" : "Criar tema"} (${picked.size} ${picked.size === 1 ? "capa" : "capas"})`}
          </Button>
        </>
      }
    >
      <TextField
        label="Nome do tema"
        placeholder="Ex.: Ursinhos"
        value={name}
        maxLength={40}
        error={nameError}
        onChange={(e) => setName(e.target.value)}
        className="mb-4"
      />
      <p className="mb-2 text-sm font-semibold">Capas deste tema</p>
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
