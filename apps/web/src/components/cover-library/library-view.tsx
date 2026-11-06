"use client";

import { cn } from "cn";
import {
  AlertTriangleIcon,
  CheckSquareIcon,
  FilterXIcon,
  PackageIcon,
  RotateCcwIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  type ActionResult,
  assignThemes,
  createTheme,
  deleteArts,
  retryArts,
  setAvailability,
} from "@/app/painel/capas/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type {
  LibraryArt,
  LibraryProduct,
  LibraryTheme,
} from "@/lib/catalog/library";
import { ArtCard } from "./art-card";
import { LibraryEmptyState } from "./empty-state";

type DialogKind = "themes" | "products" | "delete" | null;

const selectClass =
  "h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function LibraryView({
  usage,
  arts,
  themes,
  products,
}: {
  usage: "cover" | "back";
  arts: LibraryArt[];
  themes: LibraryTheme[];
  products: LibraryProduct[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [themeFilter, setThemeFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [onlyLowDpi, setOnlyLowDpi] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogKind>(null);

  const mine = useMemo(
    () => arts.filter((a) => a.usage === usage),
    [arts, usage],
  );
  const visible = useMemo(
    () =>
      mine.filter(
        (a) =>
          (themeFilter === "all" ||
            (themeFilter === "none"
              ? a.themeIds.length === 0
              : a.themeIds.includes(themeFilter))) &&
          (productFilter === "all" ||
            a.productIds === null ||
            a.productIds.includes(productFilter)) &&
          (!onlyLowDpi || a.lowDpiSizeIds.length > 0),
      ),
    [mine, themeFilter, productFilter, onlyLowDpi],
  );
  const lowCount = mine.filter((a) => a.lowDpiSizeIds.length > 0).length;
  const failed = mine.filter((a) => a.status === "failed");
  const busy = mine.some(
    (a) => a.status === "processing" || a.status === "uploading",
  );

  // Capas ainda sendo preparadas no servidor: atualiza sozinho.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [busy, router]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const act = (fn: () => Promise<ActionResult>, ok: string) =>
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(ok);
        setDialog(null);
        stopSelecting();
        router.refresh();
      } else toast.error(r.message);
    });

  if (mine.length === 0) return <LibraryEmptyState usage={usage} />;

  const filtered =
    themeFilter !== "all" || productFilter !== "all" || onlyLowDpi;
  const ids = [...selected];

  return (
    <div className="space-y-4 pb-24">
      {failed.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm">
          <span>
            {failed.length === 1
              ? "1 capa não pôde ser preparada."
              : `${failed.length} capas não puderam ser preparadas.`}{" "}
            Toque nela para ver o motivo.
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() =>
              act(
                () => retryArts({ artIds: failed.map((f) => f.id) }),
                "Tentando de novo…",
              )
            }
          >
            <RotateCcwIcon /> Tentar de novo
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {themes.length > 0 && usage === "cover" && (
          <select
            aria-label="Filtrar por tema"
            className={selectClass}
            value={themeFilter}
            onChange={(e) => setThemeFilter(e.target.value)}
          >
            <option value="all">Todos os temas</option>
            <option value="none">Sem tema</option>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.count})
              </option>
            ))}
          </select>
        )}
        {products.length > 1 && usage === "cover" && (
          <select
            aria-label="Filtrar por produto"
            className={selectClass}
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
          >
            <option value="all">Todos os produtos</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        {lowCount > 0 && (
          <Button
            variant={onlyLowDpi ? "default" : "outline"}
            className="h-10"
            onClick={() => setOnlyLowDpi((v) => !v)}
            aria-pressed={onlyLowDpi}
          >
            <AlertTriangleIcon /> DPI baixo ({lowCount})
          </Button>
        )}
        {filtered && (
          <Button
            variant="ghost"
            className="h-10"
            onClick={() => {
              setThemeFilter("all");
              setProductFilter("all");
              setOnlyLowDpi(false);
            }}
          >
            <FilterXIcon /> Limpar
          </Button>
        )}
        <div className="ml-auto">
          {selecting ? (
            <Button variant="ghost" className="h-10" onClick={stopSelecting}>
              <XIcon /> Cancelar
            </Button>
          ) : (
            <Button
              variant="outline"
              className="h-10"
              onClick={() => setSelecting(true)}
            >
              <CheckSquareIcon /> Selecionar
            </Button>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        {visible.length === mine.length
          ? `${mine.length} ${usage === "back" ? "contracapas" : "capas"}`
          : `${visible.length} de ${mine.length}`}
        {selecting && (
          <>
            {" · "}
            <button
              type="button"
              className="font-medium text-primary underline-offset-4 hover:underline"
              onClick={() =>
                setSelected(
                  selected.size === visible.length
                    ? new Set()
                    : new Set(visible.map((a) => a.id)),
                )
              }
            >
              {selected.size === visible.length
                ? "Desmarcar todas"
                : "Marcar todas"}
            </button>
          </>
        )}
      </p>

      {visible.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Nenhuma capa com esses filtros.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {visible.map((art) => (
            <li key={art.id}>
              <ArtCard
                art={art}
                selecting={selecting}
                selected={selected.has(art.id)}
                onToggle={() => toggle(art.id)}
              />
            </li>
          ))}
        </ul>
      )}

      {selecting && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-2">
            <span className="mr-auto text-sm font-medium">
              {selected.size === 0
                ? "Toque nas capas"
                : `${selected.size} selecionada${selected.size > 1 ? "s" : ""}`}
            </span>
            {usage === "cover" && (
              <>
                <Button
                  variant="outline"
                  className="h-10"
                  disabled={selected.size === 0}
                  onClick={() => setDialog("themes")}
                >
                  <TagIcon /> <span className="max-sm:sr-only">Temas</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-10"
                  disabled={selected.size === 0}
                  onClick={() => setDialog("products")}
                >
                  <PackageIcon />{" "}
                  <span className="max-sm:sr-only">Produtos</span>
                </Button>
              </>
            )}
            <Button
              variant="destructive"
              className="h-10"
              disabled={selected.size === 0}
              onClick={() => setDialog("delete")}
            >
              <Trash2Icon /> <span className="max-sm:sr-only">Apagar</span>
            </Button>
          </div>
        </div>
      )}

      <ThemesDialog
        open={dialog === "themes"}
        onOpenChange={(o) => setDialog(o ? "themes" : null)}
        themes={themes}
        pending={pending}
        count={selected.size}
        onApply={(themeIds, mode) =>
          act(
            () => assignThemes({ artIds: ids, themeIds, mode }),
            mode === "remove" ? "Temas removidos" : "Temas atualizados",
          )
        }
        onCreate={(name) =>
          startTransition(async () => {
            const r = await createTheme({ name });
            if (r.ok) router.refresh();
            else toast.error(r.message);
          })
        }
      />
      <ProductsDialog
        open={dialog === "products"}
        onOpenChange={(o) => setDialog(o ? "products" : null)}
        products={products}
        pending={pending}
        count={selected.size}
        initial={commonProducts(mine.filter((a) => selected.has(a.id)))}
        onApply={(productIds) =>
          act(
            () => setAvailability({ artIds: ids, productIds }),
            "Disponibilidade atualizada",
          )
        }
      />
      <Dialog
        open={dialog === "delete"}
        onOpenChange={(o) => setDialog(o ? "delete" : null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Apagar {selected.size} {selected.size === 1 ? "capa" : "capas"}?
            </DialogTitle>
            <DialogDescription>
              Elas saem da loja e dos destaques. Pedidos que já foram feitos não
              mudam. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                act(() => deleteArts({ artIds: ids }), "Capas apagadas")
              }
            >
              Apagar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Produtos em comum entre as capas selecionadas (null = todas em todos). */
function commonProducts(arts: LibraryArt[]): string[] | null {
  if (arts.every((a) => a.productIds === null)) return null;
  const lists = arts.map((a) => a.productIds ?? []);
  return lists.reduce(
    (acc, l) => acc.filter((x) => l.includes(x)),
    lists[0] ?? [],
  );
}

function ThemesDialog({
  open,
  onOpenChange,
  themes,
  pending,
  count,
  onApply,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  themes: LibraryTheme[];
  pending: boolean;
  count: number;
  onApply: (themeIds: string[], mode: "add" | "remove") => void;
  onCreate: (name: string) => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Temas de {count} {count === 1 ? "capa" : "capas"}
          </DialogTitle>
          <DialogDescription>
            Uma capa pode estar em vários temas. A cliente filtra por tema na
            loja.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {themes.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Crie o primeiro tema abaixo.
            </p>
          )}
          {themes.map((t) => (
            <label
              key={t.id}
              htmlFor={`theme-${t.id}`}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted"
            >
              <Checkbox
                id={`theme-${t.id}`}
                checked={picked.has(t.id)}
                onCheckedChange={(c) =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (c) n.add(t.id);
                    else n.delete(t.id);
                    return n;
                  })
                }
              />
              <span className="flex-1">{t.name}</span>
              <span className="text-xs text-muted-foreground">{t.count}</span>
            </label>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onCreate(name.trim());
            setName("");
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Novo tema (ex.: Ursinhos)"
            className="h-10"
            maxLength={40}
          />
          <Button
            type="submit"
            variant="outline"
            className="h-10"
            disabled={!name.trim() || pending}
          >
            Criar
          </Button>
        </form>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={picked.size === 0 || pending}
            onClick={() => onApply([...picked], "remove")}
          >
            Tirar destes temas
          </Button>
          <Button
            disabled={picked.size === 0 || pending}
            onClick={() => onApply([...picked], "add")}
          >
            Colocar nos temas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProductsDialog({
  open,
  onOpenChange,
  products,
  pending,
  count,
  initial,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  products: LibraryProduct[];
  pending: boolean;
  count: number;
  initial: string[] | null;
  onApply: (productIds: string[] | null) => void;
}) {
  const [all, setAll] = useState(initial === null);
  const [picked, setPicked] = useState<Set<string>>(new Set(initial ?? []));
  useEffect(() => {
    if (!open) return;
    setAll(initial === null);
    setPicked(new Set(initial ?? []));
  }, [open, initial]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Em quais produtos aparecem?</DialogTitle>
          <DialogDescription>
            Vale para {count} {count === 1 ? "capa" : "capas"}. A cliente pode
            escolher estas capas no “Faça você mesmo” dos produtos marcados, e
            você pode usá-las nos modelos prontos deles.
          </DialogDescription>
        </DialogHeader>
        <label
          htmlFor="products-all"
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-accent/50 px-3"
        >
          <Checkbox
            id="products-all"
            checked={all}
            onCheckedChange={(c) => setAll(Boolean(c))}
          />
          <span className="flex-1 font-medium">
            Todos os produtos
            <span className="block text-xs font-normal text-muted-foreground">
              Inclusive os que você criar depois
            </span>
          </span>
        </label>
        <div
          className={cn("space-y-1", all && "pointer-events-none opacity-50")}
        >
          {products.map((p) => (
            <label
              key={p.id}
              htmlFor={`product-${p.id}`}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 hover:bg-muted"
            >
              <Checkbox
                id={`product-${p.id}`}
                checked={all || picked.has(p.id)}
                onCheckedChange={(c) =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (c) n.add(p.id);
                    else n.delete(p.id);
                    return n;
                  })
                }
              />
              <span className="flex-1">{p.name}</span>
              {!p.active && (
                <span className="text-xs text-muted-foreground">inativo</span>
              )}
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button
            disabled={pending || (!all && picked.size === 0)}
            onClick={() => onApply(all ? null : [...picked])}
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
