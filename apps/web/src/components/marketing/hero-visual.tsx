import { FileCheck2 } from "lucide-react";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const COVERS = [
  { pattern: "cover-floral", name: "Jardim", price: "R$ 64,90" },
  { pattern: "cover-gingham", name: "Xadrez sálvia", price: "R$ 59,90" },
  { pattern: "cover-sky", name: "Nuvens", price: "R$ 59,90" },
  { pattern: "cover-stripes", name: "Listras", price: "R$ 54,90" },
] as const;

/** Prévia ilustrativa da loja no celular (estática; só decoração). */
function PhoneStorefront({ host }: { host: string }) {
  return (
    <div className="relative w-[232px] shrink-0 rounded-[2.4rem] bg-[var(--ink)] p-[7px] shadow-[0_30px_60px_-25px_oklch(0.3_0.06_15/0.55)] sm:w-[256px]">
      <div className="overflow-hidden rounded-[2rem] bg-[var(--card)]">
        <div className="flex items-center justify-between px-5 pt-2.5 pb-1 text-[9px] font-semibold text-foreground/70">
          <span>9:41</span>
          <span className="h-4 w-16 rounded-full bg-[var(--ink)]" />
          <span>100%</span>
        </div>
        <div className="mx-2 mb-1 truncate rounded-full bg-muted px-3 py-1 text-center text-[9px] text-muted-foreground">
          {host}/ana-papelaria
        </div>
        <div className="cover-floral h-16" />
        <div className="-mt-6 flex flex-col items-center px-3 text-center">
          <div className="grid size-12 place-items-center rounded-full border-[3px] border-[var(--card)] bg-[var(--sage)] font-display text-base font-semibold text-[var(--ink)]">
            AP
          </div>
          <p className="mt-1 font-display text-sm font-semibold">
            Ana Papelaria
          </p>
          <p className="text-[9px] text-muted-foreground">
            Agendas · Cadernos · Planners
          </p>
        </div>
        <div className="mt-2 flex gap-1.5 px-3 text-[9px] font-medium">
          <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">
            Agenda 2027
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1">Caderno</span>
          <span className="rounded-full bg-muted px-2.5 py-1">Planner</span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-3">
          {COVERS.map((c) => (
            <div key={c.name} className="flex flex-col gap-1">
              <div
                className={cn(
                  c.pattern,
                  "relative aspect-[3/4] rounded-md shadow-sm ring-1 ring-black/5",
                )}
              >
                <span className="absolute inset-x-1.5 bottom-2 rounded bg-white/80 py-0.5 text-center font-display text-[8px] italic">
                  Seu nome
                </span>
              </div>
              <p className="text-[9px] leading-tight font-medium">{c.name}</p>
              <p className="text-[9px] leading-tight text-muted-foreground">
                {c.price}
              </p>
            </div>
          ))}
        </div>
        <div className="mx-3 mb-4 rounded-full bg-primary py-2 text-center text-[10px] font-semibold text-primary-foreground">
          Personalizar
        </div>
      </div>
    </div>
  );
}

/**
 * Agenda em 3D feita com CSS (gira suavemente; para quem prefere menos movimento, fica parada).
 * TODO(editor): trocar por `Preview3D` (src/components/editor/contract.ts) via next/dynamic quando
 * o editor estiver na main, mantendo este CSS como fallback sem WebGL.
 */
function Agenda3D({ className }: { className?: string }) {
  return (
    <div className={cn("agenda-scene", className)} aria-hidden="true">
      <div className="agenda">
        <div className="agenda-back" />
        <div className="agenda-pages" />
        <div className="agenda-top" />
        <div className="agenda-front cover-floral">
          <div className="absolute inset-x-5 top-[38%] flex flex-col items-center rounded-lg bg-[var(--card)]/88 px-2 py-3 text-center shadow-sm">
            <span className="font-display text-[22px] leading-none italic">
              Mariana
            </span>
            <span className="mt-1 text-[10px] font-semibold tracking-[0.3em] text-primary">
              2027
            </span>
          </div>
        </div>
        <div
          className="agenda-wire"
          style={{ "--wire-color": "oklch(0.75 0.09 80)" } as CSSProperties}
        >
          {Array.from({ length: 17 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: argolas decorativas fixas
            <span key={i} />
          ))}
        </div>
      </div>
      <div className="agenda-shadow" />
    </div>
  );
}

export function HeroVisual({ host }: { host: string }) {
  return (
    <div className="relative mx-auto flex w-full max-w-[400px] justify-center pt-4 pb-4 sm:max-w-[480px]">
      <div className="washi absolute top-0 left-[22%] z-20 h-6 w-24 -rotate-6 rounded-[2px] opacity-90" />
      <div className="relative z-10 -translate-x-12 sm:-translate-x-16">
        <PhoneStorefront host={host} />
      </div>
      <Agenda3D className="absolute right-1 bottom-[16%] z-20 sm:right-4" />
      <div
        className="float-slow absolute top-[30%] left-0 z-30 flex items-center gap-2 rounded-2xl bg-[var(--card)] px-3 py-2.5 shadow-[0_12px_30px_-12px_oklch(0.3_0.06_15/0.45)] ring-1 ring-black/5 sm:left-2"
        style={{ "--tilt": "-2deg" } as CSSProperties}
      >
        <span className="grid size-8 place-items-center rounded-full bg-[var(--sage)]/50 text-[var(--sage-deep)]">
          <FileCheck2 className="size-4" aria-hidden="true" />
        </span>
        <span className="flex flex-col text-left leading-tight">
          <span className="text-xs font-semibold">Pedido #1043 aprovado</span>
          <span className="text-[11px] text-muted-foreground">
            PDF pronto para imprimir
          </span>
        </span>
      </div>
    </div>
  );
}
