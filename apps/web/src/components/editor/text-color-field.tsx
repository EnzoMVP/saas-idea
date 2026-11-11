"use client";
// Aba "Cor" da caixa de texto: uma cor ou degradê (duas cores + direção). O desenho do degradê é
// `textGradient` do motor — o mesmo no editor, no PDF e na miniatura.

import type {
  GradientDirection,
  TextBox,
  TextGradient,
} from "@capaki/print-engine";
import { cn } from "cn";
import { ArrowDown, ArrowDownRight, ArrowRight, Check } from "lucide-react";
import type { ReactNode } from "react";
import { ColorSwatches, TEXT_COLORS } from "./color-swatches";
import type { TextBoxPatch } from "./state";

/** Degradês prontos: [cor inicial, cor final]. */
export const TEXT_GRADIENTS: { name: string; from: string; to: string }[] = [
  { name: "Rosa e lilás", from: "#e8a0b4", to: "#8e44ad" },
  { name: "Dourado", from: "#a8761c", to: "#f2d27a" },
  { name: "Rosé", from: "#b76e79", to: "#f3c5b8" },
  { name: "Pôr do sol", from: "#e07a3f", to: "#d94f70" },
  { name: "Oceano", from: "#2f5d8a", to: "#5aa9c9" },
  { name: "Menta", from: "#3f7d4e", to: "#9ad1a4" },
  { name: "Algodão-doce", from: "#f472b6", to: "#60a5fa" },
  { name: "Noite", from: "#3b2f2f", to: "#8e44ad" },
];

const DIRECTIONS: {
  id: GradientDirection;
  label: string;
  Icon: typeof ArrowRight;
  css: string;
}[] = [
  {
    id: "horizontal",
    label: "Da esquerda para a direita",
    Icon: ArrowRight,
    css: "to right",
  },
  {
    id: "vertical",
    label: "De cima para baixo",
    Icon: ArrowDown,
    css: "to bottom",
  },
  {
    id: "diagonal",
    label: "Na diagonal",
    Icon: ArrowDownRight,
    css: "to bottom right",
  },
];

/** Fundo CSS de amostra do degradê (só para os botões; o texto usa o motor). */
export function gradientCss(
  from: string,
  to: string,
  direction: GradientDirection = "horizontal",
): string {
  const css = DIRECTIONS.find((d) => d.id === direction)?.css ?? "to right";
  return `linear-gradient(${css}, ${from}, ${to})`;
}

/** Degradê inicial ao trocar "Uma cor" → "Degradê": mantém a cor atual como início. */
export function startGradient(colorHex: string): TextGradient {
  const c = colorHex.toLowerCase();
  const preset = TEXT_GRADIENTS.find((g) => g.from === c);
  return {
    toHex: preset?.to ?? (c === "#e8a0b4" ? "#8e44ad" : "#e8a0b4"),
    direction: "horizontal",
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

const segment = (active: boolean) =>
  cn(
    "grid h-9 place-items-center rounded-lg text-sm font-medium transition-colors",
    active
      ? "bg-background shadow-sm"
      : "text-muted-foreground hover:text-foreground",
  );

export function TextColorField({
  box,
  onPatch,
}: {
  box: TextBox;
  onPatch: (patch: TextBoxPatch, key?: string) => void;
}) {
  const g = box.gradient;
  const setGradient = (p: Partial<TextGradient>, key?: string) => {
    if (g) onPatch({ gradient: { ...g, ...p } }, key);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        <button
          type="button"
          aria-pressed={!g}
          onClick={() => onPatch({ gradient: undefined })}
          className={segment(!g)}
        >
          Uma cor
        </button>
        <button
          type="button"
          aria-pressed={!!g}
          onClick={() =>
            g ? null : onPatch({ gradient: startGradient(box.colorHex) })
          }
          className={segment(!!g)}
        >
          Degradê
        </button>
      </div>

      {!g ? (
        <Field label="Cor do texto">
          <ColorSwatches
            label="Cor do texto"
            colors={TEXT_COLORS}
            value={box.colorHex}
            onChange={(colorHex) => onPatch({ colorHex }, `color:${box.id}`)}
          />
        </Field>
      ) : (
        <>
          <Field label="Degradês prontos">
            <div
              role="radiogroup"
              aria-label="Degradês prontos"
              className="flex flex-wrap gap-2"
            >
              {TEXT_GRADIENTS.map((p) => {
                const selected =
                  box.colorHex.toLowerCase() === p.from &&
                  g.toHex.toLowerCase() === p.to;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: amostra clicável (radio visual).
                  <button
                    key={p.name}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={p.name}
                    title={p.name}
                    onClick={() =>
                      onPatch({
                        colorHex: p.from,
                        gradient: { ...g, toHex: p.to },
                      })
                    }
                    className={cn(
                      "grid h-9 w-14 place-items-center rounded-full border shadow-xs transition-transform active:scale-95",
                      selected
                        ? "ring-2 ring-primary ring-offset-2"
                        : "border-black/10",
                    )}
                    style={{ background: gradientCss(p.from, p.to) }}
                  >
                    {selected ? (
                      <Check className="size-4 text-white drop-shadow" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Direção">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
              {DIRECTIONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={g.direction === id}
                  onClick={() => setGradient({ direction: id })}
                  className={segment(g.direction === id)}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Primeira cor">
            <ColorSwatches
              label="Primeira cor do degradê"
              colors={TEXT_COLORS}
              value={box.colorHex}
              onChange={(colorHex) => onPatch({ colorHex }, `color:${box.id}`)}
            />
          </Field>
          <Field label="Segunda cor">
            <ColorSwatches
              label="Segunda cor do degradê"
              colors={TEXT_COLORS}
              value={g.toHex}
              onChange={(toHex) =>
                setGradient({ toHex }, `gradient-to:${box.id}`)
              }
            />
          </Field>
        </>
      )}
    </div>
  );
}
