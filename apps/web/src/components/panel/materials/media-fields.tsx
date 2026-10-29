"use client";
// Campos de "Meus materiais" com imagem: miolo (categoria + miolo aberto) e envelope canguru (liso por cores
// ou estampado com a arte da vendedora + tema). Tudo que a vendedora sobe aqui aparece no 3D da loja.
import { cn } from "cn";
import { TextField } from "@/components/panel/form";
import { ImageUpload } from "@/components/panel/image-upload";
import {
  INTERIOR_LAYOUT_HINTS,
  INTERIOR_LAYOUT_LABELS,
  INTERIOR_LAYOUTS,
  type InteriorLayout,
} from "@/lib/interior-layouts";
import {
  COMMON_COLORS,
  COMMON_INTERIORS,
  type Material,
  type MaterialColor,
  type MaterialInput,
} from "@/lib/panel/materials";
import { ColorPicker } from "./color-picker";

export interface Theme {
  id: string;
  name: string;
}

function Chip({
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

// ── Miolo ──────────────────────────────────────────────────────────────────────

export interface InteriorDraft {
  name: string;
  layout: InteriorLayout | null;
  imageKey: string | null;
  imageUrl: string | null;
}

export function interiorDraftFrom(material: Material | null): InteriorDraft {
  return {
    name: material?.name ?? "",
    layout: material?.interiorLayout ?? null,
    imageKey: material?.imageKey ?? null,
    imageUrl: material?.imageUrl ?? null,
  };
}

export function interiorDraftToInput(d: InteriorDraft): MaterialInput | string {
  if (!d.name.trim()) return "Dê um nome ao miolo.";
  if (!d.layout) return "Escolha a categoria do miolo.";
  return {
    kind: "interior",
    name: d.name.trim(),
    interiorLayout: d.layout,
    imageKey: d.imageKey,
  };
}

export function InteriorFields({
  value,
  onChange,
  suggestNames,
}: {
  value: InteriorDraft;
  onChange: (next: InteriorDraft) => void;
  /** Mostra nomes comuns para tocar (só ao adicionar). */
  suggestNames?: boolean;
}) {
  const set = (patch: Partial<InteriorDraft>) =>
    onChange({ ...value, ...patch });
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <TextField
          label="Nome"
          hint="É o nome que a cliente vê na hora de escolher."
          placeholder="Ex.: Datado floral"
          value={value.name}
          maxLength={60}
          onChange={(e) => set({ name: e.target.value })}
        />
        {suggestNames ? (
          <div className="flex flex-wrap gap-2">
            {COMMON_INTERIORS.map((n) => (
              <Chip
                key={n}
                on={value.name === n}
                onClick={() => set({ name: n })}
              >
                {n}
              </Chip>
            ))}
          </div>
        ) : null}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Categoria</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {INTERIOR_LAYOUTS.map((layout) => (
            <button
              key={layout}
              type="button"
              aria-pressed={value.layout === layout}
              onClick={() => set({ layout })}
              className={cn(
                "rounded-xl border bg-background px-3 py-2.5 text-left transition hover:border-primary/50",
                value.layout === layout &&
                  "border-primary bg-primary/5 ring-2 ring-primary/30",
              )}
            >
              <span className="block text-sm font-semibold">
                {INTERIOR_LAYOUT_LABELS[layout]}
              </span>
              <span className="block text-xs text-muted-foreground">
                {INTERIOR_LAYOUT_HINTS[layout]}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-2">
        <p className="text-sm font-semibold">Imagem do miolo (aparece no 3D)</p>
        <p className="-mt-1 text-xs text-muted-foreground">
          Foto ou arte do miolo aberto: as duas páginas lado a lado, ou uma
          página só (repetimos dos dois lados). Sem imagem, o 3D mostra páginas
          pautadas.
        </p>
        <ImageUpload
          target={{ kind: "materialImage" }}
          maxSide={2048}
          shape="banner"
          previewUrl={value.imageUrl}
          label="Enviar miolo"
          emptyHint="Toque para enviar a imagem do miolo"
          onUploaded={async (key) => set({ imageKey: key, imageUrl: null })}
          onRemove={async () => set({ imageKey: null, imageUrl: null })}
        />
      </div>
    </div>
  );
}

// ── Envelope canguru ───────────────────────────────────────────────────────────

export interface EnvelopeDraft {
  style: "plain" | "printed";
  name: string;
  colors: MaterialColor[];
  imageKey: string | null;
  imageUrl: string | null;
  themeId: string | null;
}

export function envelopeDraftFrom(
  material: Material | null,
  defaultName: string,
): EnvelopeDraft {
  return {
    style: material?.imageKey ? "printed" : "plain",
    name: material?.name ?? defaultName,
    colors: material?.colors ?? [],
    imageKey: material?.imageKey ?? null,
    imageUrl: material?.imageUrl ?? null,
    themeId: material?.themeId ?? null,
  };
}

export function envelopeDraftToInput(d: EnvelopeDraft): MaterialInput | string {
  if (!d.name.trim()) return "Dê um nome ao envelope.";
  if (d.style === "printed") {
    if (!d.imageKey) return "Envie a arte do envelope.";
    return {
      kind: "envelope",
      name: d.name.trim(),
      colors: [],
      imageKey: d.imageKey,
      themeId: d.themeId,
    };
  }
  if (d.colors.length === 0) return "Escolha pelo menos uma cor.";
  return {
    kind: "envelope",
    name: d.name.trim(),
    colors: d.colors,
    imageKey: null,
    themeId: null,
  };
}

export function EnvelopeFields({
  value,
  onChange,
  themes,
  placeholder,
}: {
  value: EnvelopeDraft;
  onChange: (next: EnvelopeDraft) => void;
  themes: Theme[];
  placeholder: string;
}) {
  const set = (patch: Partial<EnvelopeDraft>) =>
    onChange({ ...value, ...patch });
  const printed = value.style === "printed";
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["plain", "Liso", "Nas cores que você tem"],
            ["printed", "Estampado", "Com a sua arte"],
          ] as const
        ).map(([style, label, hint]) => (
          <button
            key={style}
            type="button"
            aria-pressed={value.style === style}
            onClick={() => set({ style })}
            className={cn(
              "rounded-xl border bg-background px-3 py-2.5 text-left transition hover:border-primary/50",
              value.style === style &&
                "border-primary bg-primary/5 ring-2 ring-primary/30",
            )}
          >
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block text-xs text-muted-foreground">{hint}</span>
          </button>
        ))}
      </div>

      <TextField
        label="Nome"
        hint="É o nome que a cliente vê na hora de escolher."
        placeholder={printed ? "Ex.: Envelope ursinhos" : placeholder}
        value={value.name}
        maxLength={60}
        onChange={(e) => set({ name: e.target.value })}
      />

      {printed ? (
        <>
          <div className="grid gap-2">
            <p className="text-sm font-semibold">
              Arte do envelope (aparece no 3D)
            </p>
            <p className="-mt-1 text-xs text-muted-foreground">
              A frente do bolso, deitada: mais larga que alta (cerca de 3 × 2).
            </p>
            <ImageUpload
              target={{ kind: "materialImage" }}
              maxSide={1600}
              previewUrl={value.imageUrl}
              label="Enviar arte"
              emptyHint="Toque para enviar a arte do envelope"
              onUploaded={async (key) => set({ imageKey: key, imageUrl: null })}
              onRemove={async () => set({ imageKey: null, imageUrl: null })}
            />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold">
              Combina com qual tema?
            </legend>
            <p className="text-xs text-muted-foreground">
              Na loja, ele aparece primeiro (e já vem marcado) para quem escolhe
              uma capa desse tema.
            </p>
            <div className="flex flex-wrap gap-2">
              <Chip
                on={value.themeId === null}
                onClick={() => set({ themeId: null })}
              >
                Todos os temas
              </Chip>
              {themes.map((t) => (
                <Chip
                  key={t.id}
                  on={value.themeId === t.id}
                  onClick={() => set({ themeId: t.id })}
                >
                  {t.name}
                </Chip>
              ))}
            </div>
            {themes.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Você ainda não tem temas de capa. Crie em Capas.
              </p>
            ) : null}
          </fieldset>
        </>
      ) : (
        <ColorPicker
          common={COMMON_COLORS.envelope}
          value={value.colors}
          onChange={(colors) => set({ colors })}
        />
      )}
    </div>
  );
}
