"use client";
// Editor de um tamanho: preset, tipo de capa, preço, folha (com checagem de encaixe) e ajustes avançados em mm.
import {
  type BindingSide,
  type CoverType,
  DEFAULT_SPEC,
  type PrintSpec,
  SIZE_PRESETS,
} from "@capaki/print-engine";
import { cn } from "cn";
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  InfoIcon,
  RulerIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Field, touchInput } from "@/components/panel/form";
import { Input } from "@/components/ui/input";
import { centsToInput, parseBrlToCents } from "@/lib/panel/money";
import type { SizeInput } from "@/lib/panel/product-input";
import {
  ADVANCED_FIELDS,
  COVER_TYPE_OPTIONS,
  COVER_TYPES,
  findPreset,
  resolveSheet,
  sheetFitMessage,
  specFromPreset,
} from "@/lib/panel/size-spec";

export interface SizeDraft {
  label: string;
  presetKey: string | null;
  priceInput: string;
  spec: PrintSpec;
}

export function newSizeDraft(
  presetKey = "a5",
  coverType: CoverType = "hard_wrap",
): SizeDraft {
  const preset = findPreset(presetKey) ?? SIZE_PRESETS[0];
  if (!preset) throw new Error("sem presets");
  return {
    label: preset.label,
    presetKey: preset.key,
    priceInput: "",
    spec: specFromPreset(preset, coverType),
  };
}

export function sizeDraftFrom(size: {
  label: string;
  presetKey: string | null;
  priceCents: number;
  printSpec: PrintSpec;
}): SizeDraft {
  return {
    label: size.label,
    presetKey: size.presetKey,
    priceInput: centsToInput(size.priceCents),
    spec: size.printSpec,
  };
}

/** Converte o rascunho para a entrada das Server Actions (ou devolve o erro para a tela). */
export function sizeDraftToInput(
  draft: SizeDraft,
): { ok: true; input: SizeInput } | { ok: false; error: string } {
  const priceCents = parseBrlToCents(draft.priceInput);
  if (priceCents === null)
    return { ok: false, error: "Coloque o preço. Ex.: 59,90" };
  if (!draft.label.trim())
    return { ok: false, error: "Dê um nome ao tamanho." };
  return {
    ok: true,
    input: {
      label: draft.label.trim(),
      presetKey: draft.presetKey,
      priceCents,
      spec: draft.spec,
    },
  };
}

function parseMm(text: string): number | null {
  const value = Number(text.replace(",", ".").trim());
  return text.trim() !== "" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function formatMmInput(mm: number): string {
  return String(mm).replace(".", ",");
}

/** Campo numérico em mm que aceita vírgula. */
function MmInput({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (mm: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(formatMmInput(value));
  useEffect(() => {
    setText((current) =>
      parseMm(current) === value ? current : formatMmInput(value),
    );
  }, [value]);
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const mm = parseMm(e.target.value);
            if (mm !== null) onChange(mm);
          }}
          onBlur={() => setText(formatMmInput(value))}
          className={cn(touchInput, "pr-11")}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          mm
        </span>
      </div>
    </Field>
  );
}

function Chip({
  selected,
  onClick,
  children,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "rounded-xl border bg-background px-3 py-2.5 text-left transition hover:border-primary/50",
        selected && "border-primary bg-primary/5 ring-2 ring-primary/30",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SizeFields({
  value,
  onChange,
  error,
}: {
  value: SizeDraft;
  onChange: (next: SizeDraft) => void;
  error?: string | null;
}) {
  const priceId = useId();
  const labelId = useId();
  const [autoSwitched, setAutoSwitched] = useState(false);
  const fit = resolveSheet(value.spec);

  /** Aplica a mudança no gabarito já trocando para A3 quando não cabe. */
  function setSpec(patch: Partial<PrintSpec>) {
    const next = resolveSheet({ ...value.spec, ...patch });
    setAutoSwitched(next.status === "switched");
    onChange({ ...value, spec: next.spec });
  }

  function pickPreset(key: string | null) {
    if (key === null) {
      onChange({ ...value, presetKey: null });
      return;
    }
    const preset = findPreset(key);
    if (!preset) return;
    const next = resolveSheet({
      ...value.spec,
      sheet: "A4",
      trimWidth: preset.trimWidth,
      trimHeight: preset.trimHeight,
    });
    setAutoSwitched(next.status === "switched");
    const labelWasPreset =
      !value.label || SIZE_PRESETS.some((p) => p.label === value.label);
    onChange({
      ...value,
      presetKey: key,
      label: labelWasPreset ? preset.label : value.label,
      spec: next.spec,
    });
  }

  const selectedPreset = findPreset(value.presetKey);
  const customDims =
    !selectedPreset ||
    selectedPreset.trimWidth !== value.spec.trimWidth ||
    selectedPreset.trimHeight !== value.spec.trimHeight;

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Tamanho</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SIZE_PRESETS.map((preset) => (
            <Chip
              key={preset.key}
              selected={value.presetKey === preset.key}
              onClick={() => pickPreset(preset.key)}
            >
              <span className="block text-sm font-semibold">
                {preset.label}
              </span>
              <span className="block text-xs text-muted-foreground">
                {preset.trimWidth} × {preset.trimHeight} mm
              </span>
            </Chip>
          ))}
          <Chip
            selected={value.presetKey === null}
            onClick={() => pickPreset(null)}
          >
            <span className="block text-sm font-semibold">Outro</span>
            <span className="block text-xs text-muted-foreground">
              Medidas suas
            </span>
          </Chip>
        </div>
        {selectedPreset && !selectedPreset.confirmed ? (
          <p className="flex gap-1.5 text-xs text-muted-foreground">
            <InfoIcon className="mt-px size-3.5 shrink-0" />
            Medida sugerida. Confira com seu fornecedor e ajuste em “Ajustes
            avançados” se precisar.
          </p>
        ) : null}
        {value.presetKey === null ? (
          <div className="mt-1 grid grid-cols-2 gap-3">
            <MmInput
              label="Largura"
              value={value.spec.trimWidth}
              onChange={(trimWidth) => setSpec({ trimWidth })}
            />
            <MmInput
              label="Altura"
              value={value.spec.trimHeight}
              onChange={(trimHeight) => setSpec({ trimHeight })}
            />
          </div>
        ) : null}
      </fieldset>

      <Field
        label="Nome do tamanho"
        htmlFor={labelId}
        hint="Como a cliente vê. Ex.: A5, Pequena."
      >
        <Input
          id={labelId}
          value={value.label}
          maxLength={40}
          onChange={(e) => onChange({ ...value, label: e.target.value })}
          className={touchInput}
        />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Tipo de capa</legend>
        <div className="grid gap-2">
          {COVER_TYPES.map((type) => (
            <Chip
              key={type}
              selected={value.spec.coverType === type}
              onClick={() => setSpec({ coverType: type })}
              className="flex items-start gap-3"
            >
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                  value.spec.coverType === type
                    ? "border-primary"
                    : "border-muted-foreground/40",
                )}
              >
                {value.spec.coverType === type ? (
                  <span className="size-2.5 rounded-full bg-primary" />
                ) : null}
              </span>
              <span>
                <span className="block text-sm font-semibold">
                  {COVER_TYPE_OPTIONS[type].label}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {COVER_TYPE_OPTIONS[type].hint}
                </span>
              </span>
            </Chip>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          O tipo de capa é fixo neste tamanho. Para vender outro tipo, crie
          outro tamanho.
        </p>
      </fieldset>

      <Field
        label="Preço"
        htmlFor={priceId}
        hint="Valor que a cliente vê na sua loja."
        error={error}
      >
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted-foreground">
            R$
          </span>
          <Input
            id={priceId}
            inputMode="decimal"
            placeholder="59,90"
            value={value.priceInput}
            onChange={(e) =>
              onChange({
                ...value,
                priceInput: e.target.value.replace(/[^\d.,]/g, ""),
              })
            }
            className={cn(touchInput, "pl-10")}
          />
        </div>
      </Field>

      <div
        className={cn(
          "flex gap-3 rounded-2xl border p-3 text-sm",
          fit.status === "fits" &&
            !autoSwitched &&
            "border-emerald-200 bg-emerald-50 text-emerald-900",
          (autoSwitched || fit.status === "switched") &&
            "border-amber-200 bg-amber-50 text-amber-950",
          fit.status === "too_big" &&
            "border-destructive/30 bg-destructive/5 text-destructive",
        )}
        role="status"
      >
        {fit.status === "too_big" ? (
          <TriangleAlertIcon className="size-5 shrink-0" />
        ) : autoSwitched ? (
          <RulerIcon className="size-5 shrink-0" />
        ) : (
          <CheckCircle2Icon className="size-5 shrink-0" />
        )}
        <div className="grid gap-2">
          <p>
            {autoSwitched
              ? sheetFitMessage({
                  status: "switched",
                  spec: value.spec,
                  from: "A4",
                  to: "A3",
                })
              : sheetFitMessage(fit)}
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs">Folha:</span>
            {(["A4", "A3"] as const).map((sheet) => (
              <button
                key={sheet}
                type="button"
                onClick={() => setSpec({ sheet })}
                aria-pressed={value.spec.sheet === sheet}
                className={cn(
                  "h-8 rounded-lg border bg-background/80 px-3 text-xs font-semibold text-foreground",
                  value.spec.sheet === sheet &&
                    "border-primary bg-primary text-primary-foreground",
                )}
              >
                {sheet}
              </button>
            ))}
          </div>
        </div>
      </div>

      <details className="group rounded-2xl border bg-background">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <span>
            Ajustes avançados
            <span className="block text-xs font-normal text-muted-foreground">
              Medidas em mm. Os padrões servem para a maioria.
            </span>
          </span>
          <ChevronDownIcon className="size-5 text-muted-foreground transition group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 border-t px-4 py-4">
          {value.presetKey !== null ? (
            <div className="grid grid-cols-2 gap-3">
              <MmInput
                label="Largura final"
                value={value.spec.trimWidth}
                onChange={(trimWidth) => setSpec({ trimWidth })}
              />
              <MmInput
                label="Altura final"
                value={value.spec.trimHeight}
                onChange={(trimHeight) => setSpec({ trimHeight })}
              />
            </div>
          ) : null}
          {customDims && value.presetKey !== null ? (
            <p className="-mt-2 text-xs text-muted-foreground">
              Medidas diferentes do padrão {selectedPreset?.label}.
            </p>
          ) : null}
          <Field label="Lado do arame">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["left", "Na esquerda"],
                  ["top", "Em cima"],
                ] as [BindingSide, string][]
              ).map(([side, label]) => (
                <Chip
                  key={side}
                  selected={value.spec.bindingSide === side}
                  onClick={() => setSpec({ bindingSide: side })}
                  className="text-center text-sm font-medium"
                >
                  {label}
                </Chip>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {ADVANCED_FIELDS.map((field) => (
              <MmInput
                key={field.key}
                label={field.label}
                hint={field.hint}
                value={value.spec[field.key]}
                onChange={(mm) => setSpec({ [field.key]: mm })}
              />
            ))}
          </div>
          <button
            type="button"
            className="justify-self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
            onClick={() =>
              setSpec({
                bleed: DEFAULT_SPEC.bleed,
                wrap: DEFAULT_SPEC.wrap,
                safetyMargin: DEFAULT_SPEC.safetyMargin,
                bindingZone: DEFAULT_SPEC.bindingZone,
                printerMargin: DEFAULT_SPEC.printerMargin,
                blockThickness: DEFAULT_SPEC.blockThickness,
                bindingSide: DEFAULT_SPEC.bindingSide,
              })
            }
          >
            Voltar aos padrões
          </button>
        </div>
      </details>
    </div>
  );
}
