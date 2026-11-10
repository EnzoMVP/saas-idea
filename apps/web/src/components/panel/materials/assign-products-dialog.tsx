"use client";
// Material novo (§6.4.1): "Em quais produtos?" — todos já vêm marcados; a vendedora desmarca os que não
// usam o material. Ele entra em cada produto com todas as cores (o que faltar no grupo que já existe).
import { useId, useState } from "react";
import { toast } from "sonner";
import { addMaterialToProducts } from "@/app/painel/produtos/actions";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { useRun } from "@/components/panel/products/use-run";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

function CheckRow({
  label,
  checked,
  onChange,
  strong = false,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  strong?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        className="size-5"
      />
      <label
        htmlFor={id}
        className={
          strong
            ? "min-w-0 flex-1 cursor-pointer text-sm font-semibold"
            : "min-w-0 flex-1 cursor-pointer truncate text-sm"
        }
      >
        {label}
      </label>
    </div>
  );
}

export function AssignProductsDialog({
  materialId,
  materialName,
  products,
  onDone,
}: {
  materialId: string;
  materialName: string;
  products: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<string[]>(() =>
    products.map((p) => p.id),
  );
  const { run, pending } = useRun();
  const all = picked.length === products.length;

  async function save() {
    const r = await run(() => addMaterialToProducts(materialId, picked));
    if (!r) return;
    const parts: string[] = [];
    if (r.added > 0)
      parts.push(
        r.added === 1
          ? "Entrou em 1 produto."
          : `Entrou em ${r.added} produtos.`,
      );
    for (const s of r.skipped) parts.push(`${s.product}: ${s.reason}`);
    if (r.skipped.length > 0) toast.warning(parts.join(" "));
    else if (r.added > 0) toast.success(parts.join(" "));
    else toast.success("Já estava em todos esses produtos.");
    onDone();
  }

  return (
    <PanelDialog
      open
      onOpenChange={(open) => !open && onDone()}
      title={`Adicionar "${materialName}" aos produtos?`}
      description="Ele entra com todas as cores. Desmarque os produtos que não usam este material."
      footer={
        <>
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            onClick={onDone}
          >
            Agora não
          </Button>
          <Button
            className="h-11 rounded-xl px-6 font-semibold"
            onClick={save}
            disabled={pending || picked.length === 0}
          >
            {pending ? "Adicionando..." : "Adicionar aos produtos"}
          </Button>
        </>
      }
    >
      <div className="grid gap-1">
        <CheckRow
          label="Todos os produtos"
          strong
          checked={all}
          onChange={(on) => setPicked(on ? products.map((p) => p.id) : [])}
        />
        <ul className="grid border-t pt-1">
          {products.map((p) => (
            <li key={p.id}>
              <CheckRow
                label={p.name}
                checked={picked.includes(p.id)}
                onChange={(on) =>
                  setPicked((list) =>
                    on ? [...list, p.id] : list.filter((x) => x !== p.id),
                  )
                }
              />
            </li>
          ))}
        </ul>
      </div>
    </PanelDialog>
  );
}
