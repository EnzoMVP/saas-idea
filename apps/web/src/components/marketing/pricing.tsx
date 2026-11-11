import {
  CREDIT_PACKS,
  packDiscountPercent,
  packUnitPriceDisplayCents,
} from "@capaki/domain";
import { ArrowDown, ArrowRight, Check, Star } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatBRLShort, formatNumber } from "./money";
import { CountUp, PricingCard } from "./pricing-motion";
import { ctaClass, SectionHeading } from "./primitives";
import { SavingsCalculator } from "./savings-calculator";
import { choosePackHref } from "./site";

export function Pricing() {
  const packs = [...CREDIT_PACKS].sort((a, b) => a.credits - b.credits);
  // O preço por produto "desce" a partir do pacote mais caro por unidade: mostra a economia.
  const baseUnit = Math.round(
    Math.max(...packs.map((p) => packUnitPriceDisplayCents(p))),
  );

  return (
    <section
      id="precos"
      aria-labelledby="precos-title"
      className="scroll-mt-20 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          id="precos-title"
          title={
            <>
              Escolha seu plano e{" "}
              <span className="text-primary italic">crie sua loja</span>.
            </>
          }
          description={
            <>
              Planos mensais: todo mês você recebe os créditos do plano.{" "}
              <strong className="font-semibold text-foreground">
                1 crédito = 1 produto personalizado.
              </strong>{" "}
              Os créditos que sobram continuam com você. Depois da assinatura,
              você monta a loja e manda o link.
            </>
          }
        />
        <div className="mt-5 flex justify-center">
          <a
            href="#como-funciona"
            className={cn(ctaClass("sm", "outline"), "h-10")}
          >
            Veja como a loja funciona
            <ArrowDown className="size-4" aria-hidden="true" />
          </a>
        </div>

        <ul className="mx-auto mt-14 grid max-w-5xl gap-5 lg:grid-cols-3 lg:items-center lg:gap-0">
          {packs.map((pack, index) => {
            const unit = packUnitPriceDisplayCents(pack);
            const discount = packDiscountPercent(pack);
            const highlighted = pack.highlighted === true;
            return (
              <PricingCard
                key={pack.key}
                index={index}
                packKey={pack.key}
                highlighted={highlighted}
                className={cn(
                  "relative flex flex-col gap-5 rounded-3xl border p-6",
                  highlighted
                    ? "z-10 border-transparent bg-[var(--ink)] text-[var(--paper)] sm:p-8 lg:-mx-2 lg:py-12"
                    : "border-border/80 bg-card",
                )}
              >
                {highlighted ? (
                  <span className="washi absolute -top-4 left-1/2 inline-flex -translate-x-1/2 rotate-[-2deg] items-center gap-1.5 rounded-[2px] px-5 py-1.5 text-sm font-semibold whitespace-nowrap text-[var(--ink)]">
                    <Star
                      className="size-3.5 fill-current"
                      aria-hidden="true"
                    />
                    Melhor escolha
                  </span>
                ) : null}

                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h3
                      className={cn(
                        "font-display font-medium",
                        highlighted ? "text-3xl" : "text-2xl",
                      )}
                    >
                      {pack.name}
                    </h3>
                    <p
                      className={cn(
                        "text-sm",
                        highlighted
                          ? "text-[var(--paper)]/70"
                          : "text-muted-foreground",
                      )}
                    >
                      <CountUp
                        value={pack.credits}
                        from={0}
                        format="integer"
                        className="tabular-nums"
                      />{" "}
                      créditos todo mês
                    </p>
                  </div>
                  {discount > 0 ? (
                    <span
                      className={cn(
                        "price-sticker flex shrink-0 flex-col items-center rounded-2xl px-3.5 pt-2 pb-2.5 leading-none",
                        highlighted
                          ? "bg-primary text-primary-foreground"
                          : "bg-[var(--sage)]/40 text-[var(--sage-deep)]",
                      )}
                    >
                      <span className="text-[0.6875rem] font-semibold tracking-wider uppercase">
                        Economize
                      </span>
                      <span className="font-display text-4xl font-semibold tabular-nums">
                        {discount}%
                      </span>
                    </span>
                  ) : (
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                      Para começar
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span
                      className={cn(
                        "font-display leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums",
                        highlighted ? "text-6xl" : "text-5xl",
                      )}
                    >
                      <CountUp value={unit} from={baseUnit} format="brl" />
                    </span>
                    <span
                      className={cn(
                        "font-display text-lg italic",
                        highlighted
                          ? "text-[var(--blush)]"
                          : "text-muted-foreground",
                      )}
                    >
                      por produto
                    </span>
                  </p>
                  <p
                    className={cn(
                      "text-sm",
                      highlighted
                        ? "text-[var(--paper)]/75"
                        : "text-muted-foreground",
                    )}
                  >
                    Plano mensal:{" "}
                    <strong
                      className={cn(
                        "font-semibold whitespace-nowrap tabular-nums",
                        highlighted ? "text-[var(--paper)]" : "text-foreground",
                      )}
                    >
                      {formatBRLShort(pack.priceCents)}/mês
                    </strong>{" "}
                    por {formatNumber(pack.credits, 0)} créditos a cada mês
                  </p>
                </div>

                <Link
                  href={choosePackHref(pack.key)}
                  // Três links para a mesma tela: carrega só a escolhida, ao tocar.
                  prefetch={false}
                  className={cn(
                    ctaClass(
                      highlighted ? "lg" : "md",
                      highlighted ? "primary" : "outline",
                    ),
                    "price-cta w-full",
                  )}
                >
                  Assinar {pack.name}
                  <ArrowRight className="size-4" aria-hidden="true" />
                  <span className="sr-only">
                    : {pack.credits} créditos por mês,{" "}
                    {formatBRLShort(pack.priceCents)} por mês
                  </span>
                </Link>
              </PricingCard>
            );
          })}
        </ul>

        <ul className="mx-auto mt-12 grid max-w-3xl gap-3 text-sm text-muted-foreground sm:grid-cols-3">
          {[
            "Créditos que sobram acumulam para o mês seguinte",
            "Cobrança mensal no cartão, cancele quando quiser",
            "Crédito só sai quando você aprova o pedido",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Check
                className="mt-0.5 size-4 shrink-0 text-[var(--sage-deep)]"
                aria-hidden="true"
              />
              {item}
            </li>
          ))}
        </ul>

        <div className="mx-auto mt-16 max-w-5xl sm:mt-20">
          <SavingsCalculator />
        </div>
      </div>
    </section>
  );
}
