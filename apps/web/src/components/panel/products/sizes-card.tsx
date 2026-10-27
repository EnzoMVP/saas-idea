"use client";
import { formatMm } from "@capaki/print-engine";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  FileDownIcon,
  MoreVerticalIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import {
  addSize,
  deleteSize,
  moveSize,
  setDefaultSize,
  updateSize,
} from "@/app/painel/produtos/actions";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatBrl } from "@/lib/panel/money";
import { COVER_TYPE_OPTIONS } from "@/lib/panel/size-spec";
import {
  newSizeDraft,
  type SizeDraft,
  SizeFields,
  sizeDraftFrom,
  sizeDraftToInput,
} from "./size-fields";
import type { EditorSize } from "./types";
import { useRun } from "./use-run";

function SizeDialog({
  productId,
  size,
  open,
  onOpenChange,
}: {
  productId: string;
  size: EditorSize | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState<SizeDraft>(() =>
    size ? sizeDraftFrom(size) : newSizeDraft(),
  );
  const [error, setError] = useState<string | null>(null);
  const { run, pending } = useRun();

  async function save() {
    const input = sizeDraftToInput(draft);
    if (!input.ok) {
      setError(input.error);
      return;
    }
    setError(null);
    const result = await run(
      () =>
        size
          ? updateSize(size.id, input.input)
          : addSize(productId, input.input),
      size ? "Tamanho salvo!" : "Tamanho adicionado!",
    );
    if (result) onOpenChange(false);
  }

  return (
    <PanelDialog
      open={open}
      onOpenChange={onOpenChange}
      title={size ? `Editar ${size.label}` : "Novo tamanho"}
      description="Cada tamanho tem medidas, tipo de capa e preço próprios."
      wide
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
            disabled={pending}
          >
            {pending ? "Salvando..." : "Salvar tamanho"}
          </Button>
        </>
      }
    >
      <SizeFields value={draft} onChange={setDraft} error={error} />
    </PanelDialog>
  );
}

export function SizesCard({
  productId,
  sizes,
}: {
  productId: string;
  sizes: EditorSize[];
}) {
  const [editing, setEditing] = useState<EditorSize | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<EditorSize | null>(null);
  const { run, pending } = useRun();

  return (
    <div className="grid grid-cols-1 gap-3">
      <ul className="grid grid-cols-1 gap-2">
        {sizes.map((size, index) => (
          <li
            key={size.id}
            className="flex items-center gap-3 rounded-2xl border bg-background p-3"
          >
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => setEditing(size)}
            >
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold">{size.label}</span>
                {size.isDefault ? (
                  <Badge className="gap-1">
                    <StarIcon className="size-3" />
                    Padrão
                  </Badge>
                ) : null}
                <Badge variant="outline">Folha {size.printSpec.sheet}</Badge>
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {formatMm(size.printSpec.trimWidth)} ×{" "}
                {formatMm(size.printSpec.trimHeight)} mm ·{" "}
                {COVER_TYPE_OPTIONS[size.printSpec.coverType].label}
              </span>
              <span className="block text-sm font-semibold text-primary">
                {formatBrl(size.priceCents)}
              </span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    aria-label={`Ações de ${size.label}`}
                    disabled={pending}
                  />
                }
              >
                <MoreVerticalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuItem onClick={() => setEditing(size)}>
                  <PencilIcon />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={
                    <a
                      href={`/painel/produtos/${productId}/tamanhos/${size.id}/folha-de-teste`}
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                >
                  <FileDownIcon />
                  Folha de teste
                </DropdownMenuItem>
                {!size.isDefault ? (
                  <DropdownMenuItem
                    onClick={() =>
                      run(
                        () => setDefaultSize(size.id),
                        "Tamanho padrão trocado.",
                      )
                    }
                  >
                    <StarIcon />
                    Deixar como padrão
                  </DropdownMenuItem>
                ) : null}
                {index > 0 ? (
                  <DropdownMenuItem
                    onClick={() => run(() => moveSize(size.id, -1))}
                  >
                    <ChevronUpIcon />
                    Subir
                  </DropdownMenuItem>
                ) : null}
                {index < sizes.length - 1 ? (
                  <DropdownMenuItem
                    onClick={() => run(() => moveSize(size.id, 1))}
                  >
                    <ChevronDownIcon />
                    Descer
                  </DropdownMenuItem>
                ) : null}
                {sizes.length > 1 ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setConfirmDelete(size)}
                    >
                      <Trash2Icon />
                      Excluir
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="h-11 rounded-xl border-dashed"
        onClick={() => setEditing("new")}
      >
        <PlusIcon />
        Adicionar tamanho
      </Button>

      {editing ? (
        <SizeDialog
          key={editing === "new" ? "new" : editing.id}
          productId={productId}
          size={editing === "new" ? null : editing}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      ) : null}

      <PanelDialog
        open={confirmDelete !== null}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title={`Excluir ${confirmDelete?.label ?? "tamanho"}?`}
        description="A cliente não vai mais poder escolher este tamanho. Pedidos já feitos não mudam."
        footer={
          <>
            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => setConfirmDelete(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              className="h-11 rounded-xl"
              disabled={pending}
              onClick={async () => {
                if (!confirmDelete) return;
                await run(
                  () => deleteSize(confirmDelete.id),
                  "Tamanho excluído.",
                );
                setConfirmDelete(null);
              }}
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Se quiser só parar de vender por um tempo, arquive o produto inteiro.
        </p>
      </PanelDialog>
    </div>
  );
}
