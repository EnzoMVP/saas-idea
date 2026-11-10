"use client";
// Diálogos de grupo e de opção (arame com cor, contracapa, miolo com página aberta, informativo).
import { cn } from "cn";
import { CopyIcon, ImageIcon, PaletteIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  addGroup,
  addOption,
  renameGroup,
  setOptionImage,
  updateOption,
} from "@/app/painel/produtos/actions";
import { TextField } from "@/components/panel/form";
import { ImageUpload } from "@/components/panel/image-upload";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { Button } from "@/components/ui/button";
import {
  INTERIOR_LAYOUT_LABELS,
  INTERIOR_LAYOUTS,
  type InteriorLayout,
} from "@/lib/interior-layouts";
import {
  GROUP_KIND_HINTS,
  GROUP_KIND_LABELS,
} from "@/lib/panel/option-suggestions";
import type { BackCoverInput } from "@/lib/panel/product-input";
import { hasColor } from "@/lib/panel/product-input";
import { ColorInput } from "./color-input";
import type {
  BackArt,
  EditorGroup,
  EditorOption,
  EditorTheme,
  GroupKind,
} from "./types";
import { useRun } from "./use-run";

// Arame, miolo, envelope, marca-página e elástico entram por "Adicionar material" (com todas as cores):
// aqui só os grupos que não vêm de material.
const GROUP_KINDS: GroupKind[] = ["back_cover", "info"];

export function GroupDialog({
  productId,
  group,
  open,
  onOpenChange,
}: {
  productId: string;
  /** null = novo grupo. */
  group: EditorGroup | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(group?.name ?? "");
  const [kind, setKind] = useState<GroupKind>(group?.kind ?? "info");
  const { run, pending } = useRun();

  async function save() {
    const result = await run(
      () =>
        group
          ? renameGroup(group.id, name)
          : addGroup(productId, { name, kind }),
      group ? "Grupo salvo!" : "Grupo criado! Agora adicione as opções.",
    );
    if (result) onOpenChange(false);
  }

  return (
    <PanelDialog
      open={open}
      onOpenChange={onOpenChange}
      title={group ? "Renomear grupo" : "Novo grupo de opções"}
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
            disabled={pending || !name.trim()}
          >
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <TextField
          label="Nome do grupo"
          placeholder="Ex.: Tipo de página"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        {group ? null : (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-semibold">Tipo</legend>
            {GROUP_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  "rounded-xl border bg-background px-3 py-2.5 text-left transition hover:border-primary/50",
                  kind === k &&
                    "border-primary bg-primary/5 ring-2 ring-primary/30",
                )}
              >
                <span className="block text-sm font-semibold">
                  {GROUP_KIND_LABELS[k]}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {GROUP_KIND_HINTS[k]}
                </span>
              </button>
            ))}
          </fieldset>
        )}
      </div>
    </PanelDialog>
  );
}

type BackKind = BackCoverInput["kind"];

function initialBack(option: EditorOption | null): {
  kind: BackKind;
  colorHex: string;
  artId: string | null;
} {
  const back = option?.backCover;
  return {
    kind: back?.kind ?? "solid",
    colorHex: back?.kind === "solid" ? back.colorHex : "#f6dfe4",
    artId: back?.kind === "art" ? back.artId : null,
  };
}

function ChoiceChip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "min-h-10 rounded-full border bg-background px-3 text-sm transition hover:border-primary/50",
        on &&
          "border-primary bg-primary/5 font-semibold ring-2 ring-primary/30",
      )}
    >
      {children}
    </button>
  );
}

export function OptionDialog({
  group,
  option,
  backArts,
  themes,
  open,
  onOpenChange,
}: {
  group: EditorGroup;
  /** null = nova opção. */
  option: EditorOption | null;
  backArts: BackArt[];
  themes: EditorTheme[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(option?.name ?? "");
  const [colorHex, setColorHex] = useState(option?.colorHex ?? "#c0c0c0");
  const [back, setBack] = useState(() => initialBack(option));
  const [layout, setLayout] = useState<InteriorLayout | null>(
    option?.interiorLayout ?? null,
  );
  const [themeId, setThemeId] = useState<string | null>(
    option?.themeId ?? null,
  );
  const { run, pending } = useRun();

  function backInput(): BackCoverInput | null {
    if (group.kind !== "back_cover") return null;
    if (back.kind === "same_as_front") return { kind: "same_as_front" };
    if (back.kind === "art" && back.artId)
      return { kind: "art", artId: back.artId };
    return { kind: "solid", colorHex: back.colorHex };
  }

  async function save() {
    const input = {
      name,
      colorHex: hasColor(group.kind) ? colorHex : null,
      backCover: backInput(),
      interiorLayout: group.kind === "interior" ? layout : null,
      themeId: group.kind === "envelope" ? themeId : null,
    };
    const result = await run(
      () =>
        option ? updateOption(option.id, input) : addOption(group.id, input),
      option ? "Opção salva!" : "Opção adicionada!",
    );
    if (result) onOpenChange(false);
  }

  const backChoices: {
    kind: BackKind;
    label: string;
    icon: typeof CopyIcon;
  }[] = [
    { kind: "same_as_front", label: "Igual à capa", icon: CopyIcon },
    { kind: "solid", label: "Cor lisa", icon: PaletteIcon },
    { kind: "art", label: "Arte", icon: ImageIcon },
  ];

  return (
    <PanelDialog
      open={open}
      onOpenChange={onOpenChange}
      title={option ? `Editar ${option.name}` : `Nova opção · ${group.name}`}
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
            disabled={
              pending ||
              !name.trim() ||
              (group.kind === "back_cover" &&
                back.kind === "art" &&
                !back.artId)
            }
          >
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <TextField
          label="Nome"
          placeholder={hasColor(group.kind) ? "Ex.: Dourado" : "Ex.: Floral"}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />

        {hasColor(group.kind) ? (
          <div className="grid gap-2">
            <p className="text-sm font-semibold">Cor (para a prévia 3D)</p>
            <ColorInput label="Cor" value={colorHex} onChange={setColorHex} />
          </div>
        ) : null}

        {group.kind === "interior" ? (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-semibold">Categoria</legend>
            <div className="flex flex-wrap gap-2">
              {INTERIOR_LAYOUTS.map((l) => (
                <ChoiceChip
                  key={l}
                  on={layout === l}
                  onClick={() => setLayout(l)}
                >
                  {INTERIOR_LAYOUT_LABELS[l]}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>
        ) : null}

        {group.kind === "envelope" ? (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold">
              Combina com qual tema?
            </legend>
            <p className="text-xs text-muted-foreground">
              Na loja, ele aparece primeiro (e já vem marcado) para quem escolhe
              uma capa desse tema.
            </p>
            <div className="flex flex-wrap gap-2">
              <ChoiceChip
                on={themeId === null}
                onClick={() => setThemeId(null)}
              >
                Todos os temas
              </ChoiceChip>
              {themes.map((t) => (
                <ChoiceChip
                  key={t.id}
                  on={themeId === t.id}
                  onClick={() => setThemeId(t.id)}
                >
                  {t.name}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>
        ) : null}

        {group.kind === "back_cover" ? (
          <div className="grid gap-3">
            <p className="text-sm font-semibold">Como fica a contracapa</p>
            <div className="grid grid-cols-3 gap-2">
              {backChoices.map(({ kind, label, icon: Icon }) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={back.kind === kind}
                  onClick={() => setBack((b) => ({ ...b, kind }))}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border bg-background px-1 py-3 text-xs font-semibold transition hover:border-primary/50",
                    back.kind === kind &&
                      "border-primary bg-primary/5 text-primary ring-2 ring-primary/30",
                  )}
                >
                  <Icon className="size-5" />
                  {label}
                </button>
              ))}
            </div>
            {back.kind === "same_as_front" ? (
              <p className="text-xs text-muted-foreground">
                Usa a mesma imagem da capa, sem os textos.
              </p>
            ) : null}
            {back.kind === "solid" ? (
              <ColorInput
                label="Cor da contracapa"
                value={back.colorHex}
                onChange={(hex) => setBack((b) => ({ ...b, colorHex: hex }))}
              />
            ) : null}
            {back.kind === "art" ? (
              backArts.length === 0 ? (
                <p className="rounded-xl bg-muted/60 p-3 text-sm">
                  Você ainda não tem artes de contracapa.{" "}
                  <Link
                    href="/painel/capas"
                    className="font-medium text-primary underline"
                  >
                    Suba em Capas
                  </Link>{" "}
                  e volte aqui.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {backArts.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      aria-pressed={back.artId === art.id}
                      aria-label={art.fileName}
                      onClick={() => setBack((b) => ({ ...b, artId: art.id }))}
                      className={cn(
                        "aspect-[3/4] overflow-hidden rounded-xl border-2 border-transparent bg-muted",
                        back.artId === art.id &&
                          "border-primary ring-2 ring-primary/30",
                      )}
                    >
                      {art.thumbUrl ? (
                        // biome-ignore lint/performance/noImgElement: URL assinada temporária
                        <img
                          src={art.thumbUrl}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        <span className="p-1 text-[10px] break-all">
                          {art.fileName}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )
            ) : null}
          </div>
        ) : null}

        {option ? (
          <>
            {group.kind === "interior" ? (
              <div className="grid gap-2">
                <p className="text-sm font-semibold">
                  Imagem do miolo (aparece no 3D)
                </p>
                <p className="-mt-1 text-xs text-muted-foreground">
                  Foto ou arte do miolo aberto: as duas páginas lado a lado, ou
                  uma página só (repetimos dos dois lados). Sem ela, o 3D mostra
                  páginas pautadas.
                </p>
                <ImageUpload
                  target={{ kind: "optionSpread", optionId: option.id }}
                  maxSide={2048}
                  shape="banner"
                  previewUrl={option.spreadUrl}
                  label="Escolher imagem"
                  emptyHint="Imagem larga, as duas páginas lado a lado"
                  onUploaded={async (key) => {
                    const r = await setOptionImage(
                      option.id,
                      "optionSpread",
                      key,
                    );
                    if (!r.ok) throw new Error(r.error);
                  }}
                  onRemove={async () => {
                    await setOptionImage(option.id, "optionSpread", null);
                  }}
                />
              </div>
            ) : null}
            {group.kind === "envelope" ? (
              <div className="grid gap-2">
                <p className="text-sm font-semibold">
                  Arte do envelope estampado (aparece no 3D)
                </p>
                <p className="-mt-1 text-xs text-muted-foreground">
                  A frente do bolso, deitada: mais larga que alta (cerca de 3 ×
                  2). Sem arte, o 3D mostra o envelope na cor escolhida.
                </p>
                <ImageUpload
                  target={{ kind: "optionPattern", optionId: option.id }}
                  maxSide={1600}
                  previewUrl={option.patternUrl}
                  label="Enviar arte"
                  onUploaded={async (key) => {
                    const r = await setOptionImage(
                      option.id,
                      "optionPattern",
                      key,
                    );
                    if (!r.ok) throw new Error(r.error);
                  }}
                  onRemove={async () => {
                    await setOptionImage(option.id, "optionPattern", null);
                  }}
                />
              </div>
            ) : null}
            <div className="grid gap-2">
              <p className="text-sm font-semibold">Foto (opcional)</p>
              <ImageUpload
                target={{ kind: "optionPhoto", optionId: option.id }}
                maxSide={800}
                previewUrl={option.photoUrl}
                label="Escolher foto"
                emptyHint="Aparece ao lado do nome para a cliente."
                onUploaded={async (key) => {
                  const r = await setOptionImage(option.id, "optionPhoto", key);
                  if (!r.ok) throw new Error(r.error);
                }}
                onRemove={async () => {
                  await setOptionImage(option.id, "optionPhoto", null);
                }}
              />
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Depois de salvar, você pode colocar uma foto
            {group.kind === "interior"
              ? " e a imagem do miolo"
              : group.kind === "envelope"
                ? " e a arte do envelope"
                : ""}
            .
          </p>
        )}
      </div>
    </PanelDialog>
  );
}
