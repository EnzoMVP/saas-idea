"use client";
// Diálogos de "Meus materiais": adicionar (vários de uma vez, a partir de sugestões) e editar/apagar um material.
import { type CoverType, SIZE_PRESETS } from "@capaki/print-engine";
import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import {
  createMaterials,
  deleteMaterial,
  updateMaterial,
} from "@/app/painel/materiais/actions";
import { FormError, TextField, touchInput } from "@/components/panel/form";
import { PanelDialog } from "@/components/panel/panel-dialog";
import { useRun } from "@/components/panel/products/use-run";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  COMMON_COLORS,
  COVER_TYPE_HINTS,
  COVER_TYPE_NAMES,
  formatSizeCm,
  isColoredKind,
  type Material,
  type MaterialColor,
  type MaterialInput,
  type MaterialKind,
  type MaterialSize,
  materialSection,
} from "@/lib/panel/materials";
import { COVER_TYPES } from "@/lib/panel/size-spec";
import { AssignProductsDialog } from "./assign-products-dialog";
import { ColorPicker } from "./color-picker";
import {
  type EnvelopeDraft,
  EnvelopeFields,
  envelopeDraftFrom,
  envelopeDraftToInput,
  type InteriorDraft,
  InteriorFields,
  interiorDraftFrom,
  interiorDraftToInput,
  type Theme,
} from "./media-fields";
import {
  type WireDraft,
  WireFields,
  wireDraftFrom,
  wireDraftToInput,
} from "./wire-fields";

function Pick({
  selected,
  onClick,
  disabled,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "flex min-h-11 w-full items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-left transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50",
        selected && "border-primary bg-primary/5 ring-2 ring-primary/30",
      )}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border",
          selected && "border-primary bg-primary text-primary-foreground",
        )}
      >
        {selected ? <CheckIcon className="size-4" /> : null}
      </span>
    </button>
  );
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function parseMm(text: string): number | null {
  const value = Number(text.replace(",", ".").trim());
  return text.trim() !== "" && Number.isFinite(value) ? value : null;
}

function MmField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(touchInput, "pr-11")}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          mm
        </span>
      </div>
    </div>
  );
}

/** Tamanho personalizado: nome + largura × altura em mm. */
function CustomSize({
  name,
  width,
  height,
  onChange,
}: {
  name: string;
  width: string;
  height: string;
  onChange: (patch: { name?: string; width?: string; height?: string }) => void;
}) {
  return (
    <div className="grid gap-3">
      <TextField
        label="Nome do tamanho"
        placeholder="Ex.: Quadrado 20 cm"
        value={name}
        maxLength={40}
        onChange={(e) => onChange({ name: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-3">
        <MmField
          label="Largura"
          value={width}
          onChange={(v) => onChange({ width: v })}
        />
        <MmField
          label="Altura"
          value={height}
          onChange={(v) => onChange({ height: v })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Medidas da capa depois de cortada (sem sangria).
      </p>
    </div>
  );
}

function customSizeInput(
  name: string,
  width: string,
  height: string,
): MaterialInput | string {
  const w = parseMm(width);
  const h = parseMm(height);
  if (!name.trim()) return "Dê um nome ao tamanho.";
  if (w === null || h === null) return "Coloque a largura e a altura em mm.";
  return {
    kind: "size",
    name: name.trim(),
    size: { presetKey: null, trimWidth: w, trimHeight: h },
  };
}

// ── Adicionar ──────────────────────────────────────────────────────────────────

/** Materiais que viram opção da cliente (os que entram em produtos já criados). */
const OPTION_KINDS: MaterialKind[] = [
  "wire",
  "envelope",
  "bookmark",
  "elastic",
  "interior",
];

export function AddMaterialDialog({
  kind,
  existing,
  themes,
  products = [],
  open,
  onOpenChange,
}: {
  kind: MaterialKind;
  themes: Theme[];
  /** Produtos da loja: ao terminar, o material novo pergunta em quais deles entra (§6.4.1). */
  products?: { id: string; name: string }[];
  /** Materiais já cadastrados desta seção (sugestões repetidas ficam marcadas como "já tem"). */
  existing: Material[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const section = materialSection(kind);
  const { run, pending } = useRun();
  // Material recém-criado esperando a resposta "Em quais produtos?".
  const [assign, setAssign] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  // Sugestões escolhidas (tamanho: presetKey; capa: coverType; miolo: nome).
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState({
    on: false,
    name: "",
    width: "",
    height: "",
  });
  const [name, setName] = useState(section.defaultName ?? "");
  const [colors, setColors] = useState<MaterialColor[]>([]);
  const [wire, setWire] = useState<WireDraft>(() => wireDraftFrom(null));
  const [interior, setInterior] = useState<InteriorDraft>(() =>
    interiorDraftFrom(null),
  );
  const [envelope, setEnvelope] = useState<EnvelopeDraft>(() =>
    envelopeDraftFrom(null, section.defaultName ?? ""),
  );

  function reset() {
    setError(null);
    setPicked([]);
    setCustom({ on: false, name: "", width: "", height: "" });
    setName(section.defaultName ?? "");
    setColors([]);
    setWire(wireDraftFrom(null));
    setInterior(interiorDraftFrom(null));
    setEnvelope(envelopeDraftFrom(null, section.defaultName ?? ""));
  }

  function inputs(): MaterialInput[] | string {
    if (kind === "size") {
      const list: MaterialInput[] = [];
      for (const key of picked) {
        const preset = SIZE_PRESETS.find((p) => p.key === key);
        if (preset)
          list.push({
            kind: "size",
            name: preset.label,
            size: {
              presetKey: preset.key,
              trimWidth: preset.trimWidth,
              trimHeight: preset.trimHeight,
            },
          });
      }
      if (custom.on) {
        const one = customSizeInput(custom.name, custom.width, custom.height);
        if (typeof one === "string") return one;
        list.push(one);
      }
      return list.length ? list : "Escolha pelo menos um tamanho.";
    }
    if (kind === "cover_type") {
      const list = (picked as CoverType[]).map(
        (coverType): MaterialInput => ({
          kind: "cover_type",
          name: COVER_TYPE_NAMES[coverType],
          coverType,
        }),
      );
      return list.length ? list : "Escolha pelo menos um tipo de capa.";
    }
    if (kind === "interior") {
      const one = interiorDraftToInput(interior);
      return typeof one === "string" ? one : [one];
    }
    if (kind === "envelope") {
      const one = envelopeDraftToInput(envelope);
      return typeof one === "string" ? one : [one];
    }
    if (!name.trim()) return "Dê um nome ao material.";
    if (colors.length === 0) return "Escolha pelo menos uma cor.";
    if (kind === "wire") {
      const measures = wireDraftToInput(wire);
      if (!measures.ok) return measures.error;
      return [{ kind, name: name.trim(), colors, wire: measures.wire }];
    }
    return [{ kind, name: name.trim(), colors }];
  }

  async function save() {
    const list = inputs();
    if (typeof list === "string") {
      setError(list);
      return;
    }
    setError(null);
    const ok = await run(
      () => createMaterials(list),
      list.length > 1 ? "Materiais adicionados!" : "Material adicionado!",
    );
    if (ok) {
      reset();
      onOpenChange(false);
      // Material que vira opção da cliente: pergunta em quais produtos ele entra (todos marcados).
      const [created] = ok.ids;
      const [input] = list;
      if (
        created &&
        input &&
        ok.ids.length === 1 &&
        OPTION_KINDS.includes(input.kind) &&
        products.length > 0
      )
        setAssign({ id: created, name: input.name });
    }
  }

  const has = (match: (m: Material) => boolean) => existing.some(match);

  return (
    <>
      {assign ? (
        <AssignProductsDialog
          key={assign.id}
          materialId={assign.id}
          materialName={assign.name}
          products={products}
          onDone={() => setAssign(null)}
        />
      ) : null}
      <PanelDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) reset();
          onOpenChange(next);
        }}
        title={section.addLabel}
        description={
          kind === "size" || kind === "cover_type"
            ? "Pode escolher vários de uma vez."
            : undefined
        }
        wide={isColoredKind(kind) || kind === "interior"}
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
              {pending ? "Salvando..." : "Adicionar"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <FormError message={error} />
          {kind === "size" ? (
            <>
              <ul className="grid gap-2">
                {SIZE_PRESETS.map((preset) => {
                  const already = has((m) => m.size?.presetKey === preset.key);
                  return (
                    <li key={preset.key}>
                      <Pick
                        selected={picked.includes(preset.key)}
                        disabled={already}
                        onClick={() => setPicked(toggle(picked, preset.key))}
                      >
                        <span className="block font-semibold">
                          {preset.label}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {already ? "Você já tem" : formatSizeCm(preset)}
                        </span>
                      </Pick>
                    </li>
                  );
                })}
                <li>
                  <Pick
                    selected={custom.on}
                    onClick={() => setCustom({ ...custom, on: !custom.on })}
                  >
                    <span className="block font-semibold">Outro tamanho</span>
                    <span className="block text-xs text-muted-foreground">
                      Digite as medidas
                    </span>
                  </Pick>
                </li>
              </ul>
              {custom.on ? (
                <CustomSize
                  {...custom}
                  onChange={(patch) => setCustom({ ...custom, ...patch })}
                />
              ) : null}
            </>
          ) : null}

          {kind === "cover_type" ? (
            <ul className="grid gap-2">
              {COVER_TYPES.map((type) => {
                const already = has((m) => m.coverType === type);
                return (
                  <li key={type}>
                    <Pick
                      selected={picked.includes(type)}
                      disabled={already}
                      onClick={() => setPicked(toggle(picked, type))}
                    >
                      <span className="block font-semibold">
                        {COVER_TYPE_NAMES[type]}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {already ? "Você já tem" : COVER_TYPE_HINTS[type]}
                      </span>
                    </Pick>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {kind === "interior" ? (
            <InteriorFields
              value={interior}
              onChange={setInterior}
              suggestNames
            />
          ) : null}

          {kind === "envelope" ? (
            <EnvelopeFields
              value={envelope}
              onChange={setEnvelope}
              themes={themes}
              placeholder={section.namePlaceholder}
            />
          ) : null}

          {isColoredKind(kind) && kind !== "envelope" ? (
            <>
              <TextField
                label="Nome"
                hint="É o nome que a cliente vê na hora de escolher."
                placeholder={section.namePlaceholder}
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
              />
              {kind === "wire" ? (
                <WireFields value={wire} onChange={setWire} />
              ) : null}
              <ColorPicker
                common={COMMON_COLORS[kind]}
                value={colors}
                onChange={setColors}
              />
            </>
          ) : null}
        </div>
      </PanelDialog>
    </>
  );
}

// ── Editar ─────────────────────────────────────────────────────────────────────

function sizeText(
  size: MaterialSize | null,
  key: "trimWidth" | "trimHeight",
): string {
  return size ? String(size[key]).replace(".", ",") : "";
}

export function EditMaterialDialog({
  material,
  themes,
  onOpenChange,
}: {
  material: Material;
  themes: Theme[];
  onOpenChange: (open: boolean) => void;
}) {
  const { run, pending } = useRun();
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(material.name);
  const [width, setWidth] = useState(sizeText(material.size, "trimWidth"));
  const [height, setHeight] = useState(sizeText(material.size, "trimHeight"));
  const [coverType, setCoverType] = useState<CoverType>(
    material.coverType ?? "hard_wrap",
  );
  const [colors, setColors] = useState<MaterialColor[]>(material.colors);
  const [wire, setWire] = useState<WireDraft>(() =>
    wireDraftFrom(material.wire),
  );
  const [interior, setInterior] = useState<InteriorDraft>(() =>
    interiorDraftFrom(material),
  );
  const [envelope, setEnvelope] = useState<EnvelopeDraft>(() =>
    envelopeDraftFrom(material, material.name),
  );
  const { kind } = material;

  function input(): MaterialInput | string {
    if (kind === "interior") return interiorDraftToInput(interior);
    if (kind === "envelope") return envelopeDraftToInput(envelope);
    if (kind === "size") {
      const one = customSizeInput(name, width, height);
      if (typeof one === "string" || one.kind !== "size") return one;
      // Mantém o preset só se as medidas continuarem as dele.
      const preset = SIZE_PRESETS.find(
        (p) => p.key === material.size?.presetKey,
      );
      const keep =
        preset &&
        preset.trimWidth === one.size.trimWidth &&
        preset.trimHeight === one.size.trimHeight;
      return {
        ...one,
        size: { ...one.size, presetKey: keep ? preset.key : null },
      };
    }
    if (!name.trim()) return "Dê um nome.";
    if (kind === "cover_type") return { kind, name: name.trim(), coverType };
    if (colors.length === 0) return "Escolha pelo menos uma cor.";
    if (kind === "wire") {
      const measures = wireDraftToInput(wire);
      if (!measures.ok) return measures.error;
      return { kind, name: name.trim(), colors, wire: measures.wire };
    }
    return { kind, name: name.trim(), colors };
  }

  async function save() {
    const value = input();
    if (typeof value === "string") {
      setError(value);
      return;
    }
    setError(null);
    if (await run(() => updateMaterial(material.id, value), "Material salvo!"))
      onOpenChange(false);
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (await run(() => deleteMaterial(material.id), "Material apagado."))
      onOpenChange(false);
  }

  return (
    <PanelDialog
      open
      onOpenChange={onOpenChange}
      title={`Editar ${material.name}`}
      description="Produtos que você já criou não mudam."
      wide={isColoredKind(kind) || kind === "interior"}
      footer={
        <>
          <Button
            variant={confirmDelete ? "destructive" : "ghost"}
            className="h-11 rounded-xl sm:mr-auto"
            onClick={remove}
            disabled={pending}
          >
            {confirmDelete ? "Tocar de novo para apagar" : "Apagar"}
          </Button>
          <Button
            className="h-11 rounded-xl font-semibold"
            onClick={save}
            disabled={pending}
          >
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <FormError message={error} />
        {kind === "size" ? (
          <CustomSize
            name={name}
            width={width}
            height={height}
            onChange={(patch) => {
              if (patch.name !== undefined) setName(patch.name);
              if (patch.width !== undefined) setWidth(patch.width);
              if (patch.height !== undefined) setHeight(patch.height);
            }}
          />
        ) : kind === "interior" ? (
          <InteriorFields value={interior} onChange={setInterior} />
        ) : kind === "envelope" ? (
          <EnvelopeFields
            value={envelope}
            onChange={setEnvelope}
            themes={themes}
            placeholder={material.name}
          />
        ) : (
          <TextField
            label="Nome"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        {kind === "cover_type" ? (
          <ul className="grid gap-2">
            {COVER_TYPES.map((type) => (
              <li key={type}>
                <Pick
                  selected={coverType === type}
                  onClick={() => setCoverType(type)}
                >
                  <span className="block font-semibold">
                    {COVER_TYPE_NAMES[type]}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {COVER_TYPE_HINTS[type]}
                  </span>
                </Pick>
              </li>
            ))}
          </ul>
        ) : null}
        {kind === "wire" ? (
          <WireFields value={wire} onChange={setWire} />
        ) : null}
        {isColoredKind(kind) && kind !== "envelope" ? (
          <ColorPicker
            common={COMMON_COLORS[kind]}
            value={colors}
            onChange={setColors}
          />
        ) : null}
      </div>
    </PanelDialog>
  );
}
