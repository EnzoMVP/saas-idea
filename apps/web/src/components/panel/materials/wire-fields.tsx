"use client";
// Medidas de um tipo de arame: desenho no 3D (tipo, diâmetro, passo) e a área que ele ocupa na capa (vai para o PDF).
import { cn } from "cn";
import { useId } from "react";
import { touchInput } from "@/components/panel/form";
import { Input } from "@/components/ui/input";
import {
  COMMON_WIRE_DIAMETERS,
  DEFAULT_MATERIAL_WIRE,
  defaultWirePitch,
  type MaterialWire,
  WIRE_STYLES,
  type WireSpec,
} from "@/lib/panel/materials";

export interface WireDraft {
  style: WireSpec["style"];
  diameterText: string;
  pitchPerInch: WireSpec["pitchPerInch"];
  bindingZoneText: string;
}

const mmText = (mm: number) => String(mm).replace(".", ",");

function parseMm(text: string): number | null {
  const value = Number(text.replace(",", ".").trim());
  return text.trim() !== "" && Number.isFinite(value) ? value : null;
}

export function wireDraftFrom(wire: MaterialWire | null): WireDraft {
  const w = wire ?? DEFAULT_MATERIAL_WIRE;
  return {
    style: w.style,
    diameterText: mmText(w.diameterMm),
    pitchPerInch: w.pitchPerInch,
    bindingZoneText: mmText(w.bindingZoneMm),
  };
}

export function wireDraftToInput(
  draft: WireDraft,
): { ok: true; wire: MaterialWire } | { ok: false; error: string } {
  const diameterMm = parseMm(draft.diameterText);
  const bindingZoneMm = parseMm(draft.bindingZoneText);
  if (diameterMm === null)
    return { ok: false, error: "Coloque o diâmetro do arame." };
  if (bindingZoneMm === null)
    return { ok: false, error: "Coloque a área que o arame ocupa na capa." };
  return {
    ok: true,
    wire: {
      style: draft.style,
      diameterMm,
      pitchPerInch: draft.pitchPerInch,
      bindingZoneMm,
    },
  };
}

const PITCHES: { value: WireSpec["pitchPerInch"]; label: string }[] = [
  { value: 3, label: "3:1" },
  { value: 2, label: "2:1" },
  { value: 4, label: "4:1" },
];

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
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-xl border bg-background px-3 py-2 text-left text-sm transition hover:border-primary/50",
        selected && "border-primary bg-primary/5 ring-2 ring-primary/30",
        className,
      )}
    >
      {children}
    </button>
  );
}

function MmInput({
  id,
  value,
  onChange,
  label,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        aria-label={label}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(touchInput, "pr-11")}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
        mm
      </span>
    </div>
  );
}

export function WireFields({
  value,
  onChange,
}: {
  value: WireDraft;
  onChange: (next: WireDraft) => void;
}) {
  const zoneId = useId();
  const diameterId = useId();
  const diameter = parseMm(value.diameterText);
  const common = COMMON_WIRE_DIAMETERS.find((d) => d.mm === diameter);

  /** Trocar tipo ou diâmetro já ajusta o passo para o padrão de mercado. */
  function setShape(patch: Partial<WireDraft>) {
    const next = { ...value, ...patch };
    const mm = parseMm(next.diameterText);
    onChange(
      mm === null
        ? next
        : { ...next, pitchPerInch: defaultWirePitch(next.style, mm) },
    );
  }

  return (
    <div className="grid gap-4 rounded-2xl border p-3">
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Tipo de arame</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(WIRE_STYLES) as WireSpec["style"][]).map((style) => (
            <Chip
              key={style}
              selected={value.style === style}
              onClick={() => setShape({ style })}
            >
              <span className="block font-semibold">
                {WIRE_STYLES[style].label}
              </span>
              <span className="block text-xs text-muted-foreground">
                {WIRE_STYLES[style].hint}
              </span>
            </Chip>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <label htmlFor={diameterId} className="text-sm font-semibold">
          Diâmetro
        </label>
        <div className="grid grid-cols-4 gap-2">
          {COMMON_WIRE_DIAMETERS.map((d) => (
            <Chip
              key={d.label}
              selected={common?.label === d.label}
              onClick={() => setShape({ diameterText: mmText(d.mm) })}
              className="px-1 text-center"
            >
              {d.label}
            </Chip>
          ))}
        </div>
        <MmInput
          id={diameterId}
          value={value.diameterText}
          onChange={(diameterText) => setShape({ diameterText })}
        />
        <p className="text-xs text-muted-foreground">
          Toque numa medida ou digite. O arame precisa abraçar capas e páginas.
        </p>
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-semibold">Passo (furos por polegada)</p>
        <div className="grid grid-cols-3 gap-2">
          {PITCHES.map((p) => (
            <Chip
              key={p.value}
              selected={value.pitchPerInch === p.value}
              onClick={() => onChange({ ...value, pitchPerInch: p.value })}
              className="text-center"
            >
              {p.label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="grid gap-1.5">
        <label htmlFor={zoneId} className="text-sm font-semibold">
          Área que o arame ocupa na capa
        </label>
        <MmInput
          id={zoneId}
          value={value.bindingZoneText}
          onChange={(bindingZoneText) =>
            onChange({ ...value, bindingZoneText })
          }
        />
        <p className="text-xs text-muted-foreground">
          Faixa do lado do arame, da borda até depois dos furos. O arquivo de
          impressão não põe texto nessa faixa.
        </p>
      </div>
    </div>
  );
}
