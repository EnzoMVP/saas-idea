"use client";
import { cn } from "cn";

/** Seletor de cor (bolinha) + código hex editável. */
export function ColorInput({
  value,
  onChange,
  label,
  className,
  showHex = true,
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  className?: string;
  showHex?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <label
        className="relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-background shadow-[0_0_0_1px_var(--border)]"
        style={{ backgroundColor: value }}
      >
        <span className="sr-only">{label}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      {showHex ? (
        <input
          aria-label={`${label} (código)`}
          value={value}
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value.startsWith("#")
              ? e.target.value
              : `#${e.target.value}`;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v.toLowerCase());
          }}
          className="h-10 w-24 rounded-lg border border-input bg-background px-2 font-mono text-sm uppercase"
        />
      ) : null}
    </span>
  );
}
