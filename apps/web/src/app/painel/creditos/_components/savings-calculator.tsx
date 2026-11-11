"use client";

import {
  estimateSavings,
  formatBrl,
  SAVINGS_DEFAULT_MINUTES,
  SAVINGS_MAX_PRODUCTS,
  SAVINGS_MIN_PRODUCTS,
} from "@capaki/domain";
import { Clock } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

function formatHours(h: number): string {
  if (h < 1) return `${Math.round(h * 60)} min`;
  const rounded = Math.round(h * 10) / 10;
  return `${rounded.toLocaleString("pt-BR")} h`;
}

/** Calculadora de horas economizadas (§8). A matemática fica em @capaki/domain (savings.ts). */
export function SavingsCalculator({
  onPick,
}: {
  onPick?: (packKey: string) => void;
}) {
  const [products, setProducts] = useState(80);
  const [minutes, setMinutes] = useState(SAVINGS_DEFAULT_MINUTES);
  const productsId = useId();
  const minutesId = useId();
  const e = estimateSavings({
    productsPerMonth: products,
    minutesPerProduct: minutes,
  });

  return (
    <div className="flex flex-col gap-5 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor={productsId}>
            Quantos produtos personalizados você faz por mês?
          </Label>
          <span className="text-lg font-semibold tabular-nums">{products}</span>
        </div>
        <Slider
          id={productsId}
          aria-label="Produtos por mês"
          min={SAVINGS_MIN_PRODUCTS}
          max={SAVINGS_MAX_PRODUCTS}
          step={10}
          value={[products]}
          onValueChange={(v) =>
            setProducts(Array.isArray(v) ? (v[0] ?? products) : v)
          }
          className="py-2"
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={minutesId}>
          Quanto tempo você leva hoje em cada capa?
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={minutesId}
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            value={minutes}
            onChange={(ev) =>
              setMinutes(
                Math.max(0, Math.min(240, Number(ev.target.value) || 0)),
              )
            }
            className="h-10 w-20 text-right text-base tabular-nums"
          />
          <span className="text-sm text-muted-foreground">min</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 sm:grid-cols-4">
        <Stat
          label="Horas economizadas"
          value={`${formatHours(e.hoursSaved)}/mês`}
          strong
        />
        <Stat
          label="Plano ideal"
          value={`${e.recommendedPack.name} (${e.recommendedPack.credits}/mês)`}
        />
        <Stat
          label="Custo dos produtos"
          value={formatBrl(e.monthlyCostCents)}
        />
        <Stat
          label="Por hora economizada"
          value={formatBrl(e.costPerHourCents)}
        />
      </div>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {e.packMonths >= 1
            ? `O plano ${e.recommendedPack.name} (${e.recommendedPack.credits} créditos por mês) cobre esse ritmo; o que sobrar continua com você.`
            : `Nem o maior plano cobre esse ritmo: complete com créditos avulsos.`}
        </span>
      </p>
      {onPick && (
        <button
          type="button"
          onClick={() => onPick(e.recommendedPack.key)}
          className="text-left text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Ver plano {e.recommendedPack.name}
        </button>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={
          strong
            ? "text-lg font-semibold tabular-nums"
            : "font-medium tabular-nums"
        }
      >
        {value}
      </span>
    </div>
  );
}
