"use client";
import { cn } from "cn";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MoreVerticalIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import {
  deleteGroup,
  deleteOption,
  moveGroup,
  moveOption,
  setDefaultOption,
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
import { GROUP_KIND_LABELS } from "@/lib/panel/option-suggestions";
// Grupos de opções do produto e suas opções: padrão por grupo, ordem (subir/descer), editar, excluir.
import { hasColor } from "@/lib/panel/product-input";
import { AddMaterialDialog, type MaterialChoice } from "./add-material-dialog";
import { GroupDialog, OptionDialog } from "./option-dialogs";
import type { BackArt, EditorGroup, EditorOption, EditorTheme } from "./types";
import { useRun } from "./use-run";

function OptionVisual({
  group,
  option,
  backArts,
}: {
  group: EditorGroup;
  option: EditorOption;
  backArts: BackArt[];
}) {
  const base =
    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-background shadow-[0_0_0_1px_var(--border)]";
  const image = option.photoUrl ?? option.patternUrl ?? option.spreadUrl;
  if (image)
    return (
      <span className={cn(base, !option.photoUrl && "rounded-lg")}>
        {/* biome-ignore lint/performance/noImgElement: URL assinada temporária */}
        <img src={image} alt="" className="size-full object-cover" />
      </span>
    );
  if (hasColor(group.kind) && option.colorHex)
    return (
      <span className={base} style={{ backgroundColor: option.colorHex }} />
    );
  if (group.kind === "back_cover") {
    const back = option.backCover;
    if (back?.kind === "solid")
      return (
        <span className={base} style={{ backgroundColor: back.colorHex }} />
      );
    if (back?.kind === "art") {
      const thumb = backArts.find((a) => a.id === back.artId)?.thumbUrl;
      return (
        <span className={cn(base, "rounded-lg bg-muted")}>
          {thumb ? (
            // biome-ignore lint/performance/noImgElement: URL assinada temporária
            <img src={thumb} alt="" className="size-full object-cover" />
          ) : null}
        </span>
      );
    }
    return (
      <span
        className={cn(
          base,
          "bg-gradient-to-br from-primary/40 to-amber-200 text-xs font-bold text-white",
        )}
      >
        =
      </span>
    );
  }
  return null;
}

function GroupBlock({
  productId,
  group,
  index,
  count,
  backArts,
  themes,
}: {
  productId: string;
  group: EditorGroup;
  index: number;
  count: number;
  backArts: BackArt[];
  themes: EditorTheme[];
}) {
  const { run, pending } = useRun();
  const [editingOption, setEditingOption] = useState<
    EditorOption | "new" | null
  >(null);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <section className="rounded-2xl border bg-background p-3 sm:p-4">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 pl-1">
          <h3 className="truncate font-semibold">{group.name}</h3>
          <Badge variant="secondary" className="mt-0.5">
            {GROUP_KIND_LABELS[group.kind]}
          </Badge>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label={`Ações do grupo ${group.name}`}
                disabled={pending}
              />
            }
          >
            <MoreVerticalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuItem onClick={() => setRenaming(true)}>
              <PencilIcon />
              Renomear
            </DropdownMenuItem>
            {index > 0 ? (
              <DropdownMenuItem
                onClick={() => run(() => moveGroup(group.id, -1))}
              >
                <ChevronUpIcon />
                Subir grupo
              </DropdownMenuItem>
            ) : null}
            {index < count - 1 ? (
              <DropdownMenuItem
                onClick={() => run(() => moveGroup(group.id, 1))}
              >
                <ChevronDownIcon />
                Descer grupo
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2Icon />
              Excluir grupo
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {group.options.length === 0 ? (
        <p className="mt-3 rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
          Nenhuma opção ainda.
        </p>
      ) : (
        <ul className="mt-3 grid gap-1">
          {group.options.map((option, i) => {
            const isDefault = group.defaultOptionId === option.id;
            return (
              <li
                key={option.id}
                className="flex items-center gap-2 rounded-xl py-1 pr-1 pl-1 hover:bg-muted/40"
              >
                <OptionVisual
                  group={group}
                  option={option}
                  backArts={backArts}
                />
                <button
                  type="button"
                  className="min-w-0 flex-1 py-2 text-left text-sm"
                  onClick={() => setEditingOption(option)}
                >
                  <span className="block truncate font-medium">
                    {option.name}
                  </span>
                  {isDefault ? (
                    <span className="text-xs text-primary">Vem marcada</span>
                  ) : null}
                </button>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={
                    isDefault
                      ? `${option.name} é a padrão`
                      : `Deixar ${option.name} como padrão`
                  }
                  aria-pressed={isDefault}
                  disabled={pending}
                  onClick={() =>
                    !isDefault &&
                    run(() => setDefaultOption(group.id, option.id))
                  }
                  className={cn(
                    isDefault ? "text-primary" : "text-muted-foreground/50",
                  )}
                >
                  <StarIcon className={cn(isDefault && "fill-current")} />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-lg"
                        aria-label={`Ações de ${option.name}`}
                        disabled={pending}
                      />
                    }
                  >
                    <MoreVerticalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-44">
                    <DropdownMenuItem onClick={() => setEditingOption(option)}>
                      <PencilIcon />
                      Editar
                    </DropdownMenuItem>
                    {i > 0 ? (
                      <DropdownMenuItem
                        onClick={() => run(() => moveOption(option.id, -1))}
                      >
                        <ChevronUpIcon />
                        Subir
                      </DropdownMenuItem>
                    ) : null}
                    {i < group.options.length - 1 ? (
                      <DropdownMenuItem
                        onClick={() => run(() => moveOption(option.id, 1))}
                      >
                        <ChevronDownIcon />
                        Descer
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() =>
                        run(() => deleteOption(option.id), "Opção excluída.")
                      }
                    >
                      <Trash2Icon />
                      Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
      <Button
        variant="ghost"
        className="mt-1 h-10 rounded-xl text-primary"
        onClick={() => setEditingOption("new")}
      >
        <PlusIcon />
        Adicionar opção
      </Button>

      {editingOption ? (
        <OptionDialog
          key={editingOption === "new" ? "new" : editingOption.id}
          group={group}
          option={editingOption === "new" ? null : editingOption}
          backArts={backArts}
          themes={themes}
          open
          onOpenChange={(open) => !open && setEditingOption(null)}
        />
      ) : null}
      {renaming ? (
        <GroupDialog
          productId={productId}
          group={group}
          open
          onOpenChange={setRenaming}
        />
      ) : null}
      <PanelDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Excluir o grupo ${group.name}?`}
        description="O grupo e todas as opções dele somem da loja. Pedidos já feitos não mudam."
        footer={
          <>
            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => setConfirmDelete(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              className="h-11 rounded-xl"
              disabled={pending}
              onClick={async () => {
                await run(() => deleteGroup(group.id), "Grupo excluído.");
                setConfirmDelete(false);
              }}
            >
              Excluir grupo
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {group.options.length}{" "}
          {group.options.length === 1 ? "opção" : "opções"} neste grupo.
        </p>
      </PanelDialog>
    </section>
  );
}

export function OptionGroupsCard({
  productId,
  groups,
  backArts,
  themes,
  materials,
}: {
  productId: string;
  groups: EditorGroup[];
  backArts: BackArt[];
  themes: EditorTheme[];
  materials: MaterialChoice[];
}) {
  const [adding, setAdding] = useState(false);
  const [addingMaterial, setAddingMaterial] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-3">
      {groups.length === 0 ? (
        <p className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
          Sem opções: a cliente só escolhe a capa e o tamanho. Adicione os
          materiais deste produto (arame, miolo, elástico...).
        </p>
      ) : null}
      {groups.map((group, index) => (
        <GroupBlock
          key={group.id}
          productId={productId}
          group={group}
          index={index}
          count={groups.length}
          backArts={backArts}
          themes={themes}
        />
      ))}
      <Button
        className="h-11 rounded-xl"
        onClick={() => setAddingMaterial(true)}
      >
        <PlusIcon />
        Adicionar material
      </Button>
      <Button
        variant="outline"
        className="h-11 rounded-xl border-dashed"
        onClick={() => setAdding(true)}
      >
        <PlusIcon />
        Outro grupo (contracapa, informativo)
      </Button>
      {addingMaterial ? (
        <AddMaterialDialog
          productId={productId}
          materials={materials}
          open
          onOpenChange={setAddingMaterial}
        />
      ) : null}
      {adding ? (
        <GroupDialog
          productId={productId}
          group={null}
          open
          onOpenChange={setAdding}
        />
      ) : null}
    </div>
  );
}
