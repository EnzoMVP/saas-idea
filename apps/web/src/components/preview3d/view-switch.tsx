"use client";
// Celular: alternador grande Editar × 3D logo acima da prévia, preso no topo (abaixo do cabeçalho)
// enquanto a pessoa rola pelo editor. O lado "Ver em 3D" fica destacado na cor da marca para ser notado.
// Usado na loja e no painel, para a vendedora ver o 3D do mesmo jeito que a cliente.
import { Box, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export type EditorView = "edit" | "3d";

export function ViewSwitch({
  view,
  onChange,
  className,
}: {
  view: EditorView;
  onChange: (v: EditorView) => void;
  /** Posição presa no topo (altura do cabeçalho da página). */
  className?: string;
}) {
  return (
    <div className={cn("sticky top-16 z-20 mb-3", className)}>
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 shadow-md shadow-foreground/5 ring-1 ring-foreground/5"
        role="tablist"
        aria-label="Visualização"
        data-testid="view-switch"
      >
        {(
          [
            ["edit", "Editar capa", PenLine],
            ["3d", "Ver em 3D", Box],
          ] as const
        ).map(([v, label, Icon]) => {
          const active = view === v;
          return (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(v)}
              data-testid={`view-${v}`}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-xl text-[0.95rem] font-semibold transition active:scale-[0.98]",
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : v === "3d"
                    ? "bg-background text-primary ring-1 ring-primary/30"
                    : "text-muted-foreground",
              )}
            >
              <Icon className="size-5" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** true a partir da largura em que editor e 3D ficam lado a lado. */
export function useMinWidth(px: number): boolean {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [px]);
  return match;
}
