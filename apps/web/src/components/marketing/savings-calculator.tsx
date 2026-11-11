"use client";

import { estimateSavings } from "@capaki/domain";
import { ArrowRight, Clock, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { formatBRL, formatBRLShort, formatNumber } from "./money";
import { ctaClass } from "./primitives";
import { choosePackHref } from "./site";

const MIN_PRODUCTS = 10;
const MAX_PRODUCTS = 500;
const DEFAULT_PRODUCTS = 80;
const DEFAULT_MINUTES = 20;
const MAX_MINUTES = 240;

export function clampMinutes(raw: string): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_MINUTES);
}

/** "Mais de 4 dias", "Cerca de 2 dias": nunca "quase" para um valor acima do número. */
export function workDaysLabel(days: number): string {
  const whole = Math.floor(days);
  const unit = whole === 1 ? "dia" : "dias";
  return days - whole < 0.05
    ? `Cerca de ${formatNumber(whole, 0)} ${unit}`
    : `Mais de ${formatNumber(whole, 0)} ${unit}`;
}

/** Se o plano recomendado cobre o mês no ritmo informado (o que sobra acumula); senão, o que fazer. */
export function packDurationLabel(months: number, products: number): string {
  if (months <= 0) return "";
  if (months < 1)
    return `Não cobre os ${formatNumber(products, 0)} produtos do mês: suba para um plano maior quando precisar: a diferença de créditos entra na hora.`;
  const left = Math.round(months * products - products);
  if (left <= 0) return "Cobre exatamente o seu mês.";
  return `Cobre o seu mês e sobram ${formatNumber(left, 0)} créditos, que continuam com você.`;
}

/** Valor exibido que corre até o alvo (250ms); sem movimento, troca direto. */
function useCountTo(target: number, ms = 250): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / ms);
      const value = origin + (target - origin) * (1 - (1 - t) ** 3);
      from.current = value;
      setShown(t < 1 ? Math.round(value * 10) / 10 : target);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}

export function SavingsCalculator() {
  const productsId = useId();
  const minutesId = useId();
  const [products, setProducts] = useState(DEFAULT_PRODUCTS);
  const [minutesText, setMinutesText] = useState(String(DEFAULT_MINUTES));
  const minutes = clampMinutes(minutesText);

  const result = estimateSavings({
    productsPerMonth: products,
    minutesPerProduct: minutes,
  });
  const workDays = result.hoursSaved / 8;
  const hoursShown = useCountTo(result.hoursSaved);

  function stepMinutes(delta: number) {
    setMinutesText(String(Math.min(MAX_MINUTES, Math.max(1, minutes + delta))));
  }

  return (
    // Mora dentro da seção de preços: ajuda a escolher o pacote e já leva à compra dele.
    <section
      id="calculadora"
      aria-labelledby="calculadora-title"
      className="scroll-mt-20"
    >
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-border/80 bg-card shadow-[0_30px_60px_-40px_oklch(0.3_0.06_15/0.5)] lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-8 p-6 sm:p-10">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">
              Não sabe qual escolher?
            </p>
            <h3
              id="calculadora-title"
              className="font-display text-3xl leading-[1.1] font-medium text-balance sm:text-4xl"
            >
              Quanto tempo você ganha por mês?
            </h3>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-4">
              <label htmlFor={productsId} className="font-medium">
                Quantos produtos personalizados você faz por mês?
              </label>
              <output
                htmlFor={productsId}
                className="font-display text-3xl font-medium text-primary tabular-nums"
              >
                {products}
              </output>
            </div>
            <Slider
              id={productsId}
              min={MIN_PRODUCTS}
              max={MAX_PRODUCTS}
              step={5}
              // Array: o Slider do shadcn cria um polegar por item (número solto vira 2 polegares).
              value={[products]}
              onValueChange={(v) =>
                setProducts(Array.isArray(v) ? (v[0] ?? MIN_PRODUCTS) : v)
              }
              // O nome do polegar repete o rótulo visível (comando de voz acha pelo que se lê).
              aria-label="Quantos produtos personalizados você faz por mês?"
              className="py-3 [&_[data-slot=slider-thumb]]:size-6 [&_[data-slot=slider-thumb]]:border-2 [&_[data-slot=slider-thumb]]:border-primary [&_[data-slot=slider-thumb]]:shadow-md [&_[data-slot=slider-track]]:h-2"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{MIN_PRODUCTS}</span>
              <span>{MAX_PRODUCTS}</span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <label htmlFor={minutesId} className="font-medium">
              Quanto tempo você leva hoje para montar cada um?
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepMinutes(-5)}
                className="grid size-11 place-items-center rounded-full border-2 border-[color-mix(in_oklch,var(--muted-foreground),var(--card)_20%)] bg-background outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                aria-label="Menos 5 minutos"
              >
                <Minus className="size-4" aria-hidden="true" />
              </button>
              <div className="relative">
                <input
                  id={minutesId}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_MINUTES}
                  value={minutesText}
                  onChange={(e) => setMinutesText(e.target.value)}
                  onBlur={() => setMinutesText(String(minutes))}
                  className="h-11 w-28 rounded-xl border-2 border-[color-mix(in_oklch,var(--muted-foreground),var(--card)_20%)] bg-background pr-12 pl-4 text-lg font-semibold tabular-nums outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/30"
                />
                <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground">
                  min
                </span>
              </div>
              <button
                type="button"
                onClick={() => stepMinutes(5)}
                className="grid size-11 place-items-center rounded-full border-2 border-[color-mix(in_oklch,var(--muted-foreground),var(--card)_20%)] bg-background outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                aria-label="Mais 5 minutos"
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Conte o tempo de arte, ajustes e mensagens com a cliente.
            </p>
          </div>
        </div>

        <div className="paper-grain flex flex-col gap-6 border-t border-border/80 bg-accent/50 p-6 sm:p-10 lg:border-t-0 lg:border-l">
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {`${formatNumber(result.hoursSaved)} horas economizadas por mês. Plano ideal: ${result.recommendedPack.name}.`}
          </p>
          <div className="flex flex-col gap-1">
            <p className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Clock className="size-4" aria-hidden="true" />
              Você economiza por mês
            </p>
            <p
              className="font-display text-6xl leading-none font-medium tabular-nums"
              data-testid="hours-saved"
            >
              {formatNumber(hoursShown)}
              <span className="ml-2 text-2xl text-muted-foreground">horas</span>
            </p>
            {workDays >= 1 ? (
              <p className="text-sm text-muted-foreground">
                {workDaysLabel(workDays)} de trabalho de 8 horas.
              </p>
            ) : null}
          </div>

          <dl className="grid grid-cols-2 gap-x-6 border-y border-border/80 text-sm">
            <div className="col-span-2 border-b border-border/80 py-4">
              <dt className="text-muted-foreground">Plano ideal</dt>
              <dd
                className="mt-1 text-lg font-semibold"
                data-testid="recommended-pack"
              >
                {result.recommendedPack.name}:{" "}
                {formatNumber(result.recommendedPack.credits, 0)} créditos por
                mês a{" "}
                <span className="whitespace-nowrap">
                  {formatBRLShort(result.recommendedPack.priceCents)}/mês
                </span>
              </dd>
              <dd className="mt-1 text-xs text-muted-foreground">
                {packDurationLabel(result.packMonths, products)}
              </dd>
            </div>
            <div className="py-4">
              <dt className="text-muted-foreground">
                Custo dos produtos no mês
              </dt>
              <dd
                className="mt-1 text-lg font-semibold whitespace-nowrap tabular-nums"
                data-testid="monthly-cost"
              >
                {formatBRL(result.monthlyCostCents)}
              </dd>
            </div>
            <div className="py-4">
              <dt className="text-muted-foreground">Por hora economizada</dt>
              <dd
                className="mt-1 text-lg font-semibold whitespace-nowrap tabular-nums text-[var(--rose-deep)]"
                data-testid="cost-per-hour"
              >
                {formatBRL(result.costPerHourCents)}
              </dd>
            </div>
          </dl>

          <Link
            href={choosePackHref(result.recommendedPack.key)}
            prefetch={false}
            className={cn(
              ctaClass("lg"),
              "h-auto min-h-13 w-full py-3 text-center whitespace-normal",
            )}
          >
            Assinar o plano {result.recommendedPack.name}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <p className="text-xs text-muted-foreground">
            Custo calculado pelo preço por produto do plano. O que sobrar do mês
            fica para o mês seguinte.
          </p>
        </div>
      </div>
    </section>
  );
}
