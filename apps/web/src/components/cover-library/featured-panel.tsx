"use client";

import { cn } from "cn";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  Loader2Icon,
  StarIcon,
  StarOffIcon,
} from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { listProductDesigns, setFeatured } from "@/app/painel/capas/actions";
import { Button } from "@/components/ui/button";
import type { FeaturedDesign, LibraryProduct } from "@/lib/catalog/library";

const MAX_FEATURED = 24;

export function FeaturedPanel({
  products,
  counts,
}: {
  products: LibraryProduct[];
  counts: Record<string, number>;
}) {
  const active = products.filter((p) => p.active);
  const [productId, setProductId] = useState(active[0]?.id ?? "");
  const [designs, setDesigns] = useState<FeaturedDesign[] | null>(null);
  const [featured, setFeaturedIds] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!productId) return;
    let alive = true;
    setDesigns(null);
    listProductDesigns({ productId }).then((list) => {
      if (!alive) return;
      setDesigns(list);
      setFeaturedIds(
        list
          .filter((d) => d.featuredPosition !== null)
          .sort((a, b) => (a.featuredPosition ?? 0) - (b.featuredPosition ?? 0))
          .map((d) => d.designId),
      );
      setDirty(false);
    });
    return () => {
      alive = false;
    };
  }, [productId]);

  if (active.length === 0)
    return (
      <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
        Crie um produto primeiro. Os destaques são escolhidos por produto.
      </p>
    );

  const byId = new Map((designs ?? []).map((d) => [d.designId, d]));
  const update = (next: string[]) => {
    setFeaturedIds(next);
    setDirty(true);
  };
  const toggle = (id: string) => {
    if (featured.includes(id)) return update(featured.filter((x) => x !== id));
    if (featured.length >= MAX_FEATURED) {
      toast.info(`Até ${MAX_FEATURED} destaques por produto.`);
      return;
    }
    update([...featured, id]);
  };
  const move = (i: number, d: -1 | 1) => {
    const n = [...featured];
    const [x] = n.splice(i, 1);
    if (x) n.splice(i + d, 0, x);
    update(n);
  };

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Produto"
          className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
        >
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({counts[p.id] ?? 0} destaques)
            </option>
          ))}
        </select>
        <p className="text-sm text-muted-foreground">
          Os destaques aparecem primeiro na loja, nesta ordem.
        </p>
      </div>

      {designs === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" /> Carregando modelos…
        </div>
      ) : designs.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Nenhuma capa disponível neste produto ainda.
        </p>
      ) : (
        <>
          <section className="space-y-2">
            <h3 className="font-medium">Destaques ({featured.length})</h3>
            {featured.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Toque na estrela das capas abaixo para destacar.
              </p>
            ) : (
              <ol className="space-y-2">
                {featured.map((id, i) => {
                  const d = byId.get(id);
                  if (!d) return null;
                  return (
                    <li
                      key={id}
                      className="flex items-center gap-3 rounded-xl border p-2"
                    >
                      <span className="w-5 text-center text-sm font-semibold text-muted-foreground">
                        {i + 1}
                      </span>
                      {d.thumbUrl && (
                        // biome-ignore lint/performance/noImgElement: miniatura da rota /m
                        <img
                          src={d.thumbUrl}
                          alt=""
                          className="h-14 w-10 rounded-md object-cover"
                        />
                      )}
                      <span className="flex-1 truncate text-sm">
                        {d.fileName}
                      </span>
                      <Button
                        size="icon-lg"
                        variant="ghost"
                        aria-label="Subir"
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        size="icon-lg"
                        variant="ghost"
                        aria-label="Descer"
                        disabled={i === featured.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDownIcon />
                      </Button>
                      <Button
                        size="icon-lg"
                        variant="ghost"
                        aria-label="Tirar dos destaques"
                        onClick={() => toggle(id)}
                      >
                        <StarOffIcon />
                      </Button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="font-medium">Todas as capas deste produto</h3>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {designs.map((d) => {
                const on = featured.includes(d.designId);
                return (
                  <li key={d.designId}>
                    <button
                      type="button"
                      onClick={() => toggle(d.designId)}
                      aria-pressed={on}
                      aria-label={`${on ? "Tirar" : "Destacar"} ${d.fileName}`}
                      className={cn(
                        "relative block aspect-[3/4] w-full overflow-hidden rounded-lg bg-muted ring-2 ring-transparent transition",
                        on && "ring-primary",
                      )}
                    >
                      {d.thumbUrl && (
                        // biome-ignore lint/performance/noImgElement: miniatura da rota /m
                        <img
                          src={d.thumbUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      )}
                      <span
                        className={cn(
                          "absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-black/30 text-white",
                          on && "bg-primary",
                        )}
                      >
                        <StarIcon
                          className={cn("size-4", on && "fill-current")}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-end gap-2">
            <span className="mr-auto text-sm">Alterações não salvas</span>
            <Button
              className="h-11 px-6"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await setFeatured({
                    productId,
                    designIds: featured,
                  });
                  if (r.ok) {
                    toast.success("Destaques salvos");
                    setDirty(false);
                  } else toast.error(r.message);
                })
              }
            >
              Salvar destaques
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
