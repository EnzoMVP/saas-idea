"use client";
// Seletor de fontes: cada opção mostra o próprio texto da cliente escrito na fonte. A prévia usa a fonte
// via CSS (é só interface); a capa em si é desenhada com os contornos do fontkit. Cada fonte só é baixada
// quando o item aparece na tela.

import { cn } from "cn";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cssFamilyFor, ensureCssFont } from "@/lib/fonts/client";
import type { FontOption } from "./contract";

const CATEGORY_LABELS: Record<string, string> = {
  manuscritas: "Manuscritas",
  delicadas: "Delicadas",
  divertidas: "Divertidas",
  elegantes: "Elegantes",
  modernas: "Modernas",
};

function FontItem({
  font,
  text,
  selected,
  onSelect,
}: {
  font: FontOption;
  text: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          ensureCssFont(font)
            .then(() => alive && setReady(true))
            .catch(() => {});
        }
      },
      { rootMargin: "120px" },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [font]);

  return (
    <button
      ref={ref}
      type="button"
      role="option"
      aria-selected={selected}
      data-font-id={font.id}
      onClick={onSelect}
      className={cn(
        "relative flex h-[68px] min-w-0 flex-col items-start justify-center gap-0.5 rounded-xl border bg-card px-3 text-left transition-colors active:scale-[0.98]",
        selected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "hover:bg-muted",
      )}
    >
      <span
        className={cn(
          "block w-full truncate text-xl leading-tight transition-opacity",
          ready ? "opacity-100" : "opacity-0",
        )}
        style={{ fontFamily: ready ? `"${cssFamilyFor(font.id)}"` : undefined }}
      >
        {text || font.family}
      </span>
      {!ready ? (
        <span className="absolute top-3 left-3 h-5 w-2/3 animate-pulse rounded bg-muted" />
      ) : null}
      <span className="block w-full truncate text-[11px] text-muted-foreground">
        {font.family}
      </span>
      {selected ? (
        <Check className="absolute top-2 right-2 size-3.5 text-primary" />
      ) : null}
    </button>
  );
}

export function FontPicker({
  fonts,
  value,
  text,
  onChange,
}: {
  fonts: FontOption[];
  value: string;
  text: string;
  onChange: (fontId: string) => void;
}) {
  const visible = fonts.filter((f) => !f.hidden || f.id === value);
  const categories = [...new Set(visible.map((f) => f.category ?? "outras"))];
  const [category, setCategory] = useState<string | null>(null);
  const shown = category
    ? visible.filter((f) => (f.category ?? "outras") === category)
    : visible;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {[null, ...categories].map((c) => (
          <button
            key={c ?? "todas"}
            type="button"
            onClick={() => setCategory(c)}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
              category === c
                ? "border-foreground bg-foreground text-background"
                : "bg-background hover:bg-muted",
            )}
          >
            {c === null
              ? "Todas"
              : c === "outras"
                ? "Da loja"
                : (CATEGORY_LABELS[c] ?? c)}
          </button>
        ))}
      </div>
      <div
        role="listbox"
        aria-label="Fontes"
        className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-1"
      >
        {shown.map((f) => (
          <FontItem
            key={f.id}
            font={f}
            text={text}
            selected={f.id === value}
            onSelect={() => onChange(f.id)}
          />
        ))}
      </div>
    </div>
  );
}
