"use client";
// "Adicionar material" na página do produto (§6.4.1): os materiais da vendedora entram com TODAS as cores;
// ela tira depois o que este produto não tem. Nada de criar grupo vazio e cadastrar cor por cor.
import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { addMaterialsToProduct } from "@/app/painel/produtos/actions";
import { Swatch } from "@/components/panel/materials/color-picker";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { Button } from "@/components/ui/button";
import { useRun } from "./use-run";

/** Material da vendedora visto do produto: o que acontece se ela tocar nele. */
export interface MaterialChoice {
  id: string;
  name: string;
  kindLabel: string;
  colors: { name: string; hex: string }[];
  imageUrl: string | null;
  /** "add": entra tudo; "more": entram `missing` opções; "present": já está; "blocked": não combina. */
  status: "add" | "more" | "present" | "blocked";
  missing: number;
  reason: string | null;
}

function statusText(m: MaterialChoice): string {
  if (m.status === "present") return "Já está neste produto";
  if (m.status === "blocked") return m.reason ?? "Não combina com este produto";
  if (m.status === "more")
    return m.missing === 1 ? "Falta 1 opção" : `Faltam ${m.missing} opções`;
  return m.colors.length > 1 ? `Entra com ${m.colors.length} cores` : "Entra";
}

export function AddMaterialDialog({
  productId,
  materials,
  open,
  onOpenChange,
}: {
  productId: string;
  materials: MaterialChoice[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const addable = materials.filter(
    (m) => m.status === "add" || m.status === "more",
  );
  const [picked, setPicked] = useState<string[]>([]);
  const { run, pending } = useRun();

  async function save() {
    const r = await run(() => addMaterialsToProduct(productId, picked));
    if (!r) return;
    if (r.skipped.length > 0) toast.warning(r.skipped.join(" "));
    else toast.success("Material adicionado com todas as opções.");
    setPicked([]);
    onOpenChange(false);
  }

  return (
    <PanelDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Adicionar material"
      description="Toque nos materiais que este produto usa. Eles entram com todas as cores; depois é só tirar as que ele não tem."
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
            className="h-11 rounded-xl px-6"
            onClick={save}
            disabled={pending || picked.length === 0}
          >
            Adicionar
          </Button>
        </>
      }
    >
      {materials.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Você ainda não cadastrou arames, envelopes, marca-páginas, elásticos
          ou miolos.{" "}
          <Link
            href="/painel/materiais"
            className="font-medium text-primary underline"
          >
            Cadastrar materiais
          </Link>
        </p>
      ) : (
        <ul className="grid gap-2">
          {materials.map((m) => {
            const can = m.status === "add" || m.status === "more";
            const on = picked.includes(m.id);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!can}
                  onClick={() =>
                    setPicked((p) =>
                      on ? p.filter((x) => x !== m.id) : [...p, m.id],
                    )
                  }
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border bg-background p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                    on && "border-primary bg-primary/5 ring-2 ring-primary/30",
                  )}
                >
                  {m.imageUrl ? (
                    // biome-ignore lint/performance/noImgElement: miniatura servida por /m
                    <img
                      src={m.imageUrl}
                      alt=""
                      className="size-11 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="flex w-11 shrink-0 flex-wrap justify-center gap-0.5">
                      {m.colors.slice(0, 4).map((c) => (
                        <Swatch key={c.name} hex={c.hex} />
                      ))}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {m.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {m.kindLabel} · {statusText(m)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border",
                      on && "border-primary bg-primary text-primary-foreground",
                      m.status === "present" &&
                        "border-transparent bg-muted text-muted-foreground",
                    )}
                  >
                    {on || m.status === "present" ? (
                      <CheckIcon className="size-4" />
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {materials.length > 0 && addable.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Todos os seus materiais já estão neste produto.
        </p>
      ) : null}
    </PanelDialog>
  );
}
