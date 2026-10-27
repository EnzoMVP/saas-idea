"use client";

import { cn } from "cn";
import { Check, Plus } from "lucide-react";

export const TEXT_COLORS = [
  "#3b2f2f",
  "#000000",
  "#ffffff",
  "#c9a227",
  "#b76e79",
  "#e8a0b4",
  "#d94f70",
  "#8e44ad",
  "#2f5d8a",
  "#5aa9c9",
  "#3f7d4e",
  "#e07a3f",
];

export const PLATE_COLORS = [
  "#ffffff",
  "#fdf6ec",
  "#f6dfe4",
  "#e3eef6",
  "#e6f2e1",
  "#3b2f2f",
  "#000000",
  "#c9a227",
];

function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 186;
}

export function ColorSwatches({
  value,
  onChange,
  colors,
  label,
}: {
  value: string;
  onChange: (hex: string) => void;
  colors: string[];
  label: string;
}) {
  const custom = !colors.includes(value.toLowerCase());
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {colors.map((c) => {
        const selected = value.toLowerCase() === c;
        return (
          // biome-ignore lint/a11y/useSemanticElements: amostra de cor clicável (radio visual).
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c}
            onClick={() => onChange(c)}
            className={cn(
              "grid size-9 place-items-center rounded-full border shadow-xs transition-transform active:scale-95",
              selected
                ? "ring-2 ring-primary ring-offset-2"
                : "border-black/10",
            )}
            style={{ backgroundColor: c }}
          >
            {selected ? (
              <Check
                className={cn(
                  "size-4",
                  isLight(c) ? "text-black/70" : "text-white",
                )}
              />
            ) : null}
          </button>
        );
      })}
      <label
        className={cn(
          "relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border shadow-xs",
          custom ? "ring-2 ring-primary ring-offset-2" : "border-black/10",
        )}
        style={{
          background: custom
            ? value
            : "conic-gradient(#f87171,#facc15,#4ade80,#38bdf8,#a78bfa,#f472b6,#f87171)",
        }}
        title="Outra cor"
      >
        <Plus
          className={cn(
            "size-4",
            custom && isLight(value) ? "text-black/70" : "text-white",
          )}
        />
        <input
          type="color"
          aria-label="Outra cor"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}
