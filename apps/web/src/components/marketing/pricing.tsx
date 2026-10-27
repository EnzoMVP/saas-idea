import { CREDIT_PACKS, packUnitPriceCents } from "@capaki/domain";
import { Check, Star } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatBRL, formatBRLShort, formatNumber } from "./money";
import { ctaClass, SectionHeading } from "./primitives";
import { BUY_CREDITS_HREF } from "./site";

/** Desconto por produto em relação ao menor pacote (ex.: 50%). */
export function packDiscountPercent(
  unitCents: number,
  baseUnitCents: number,
): number {
  if (baseUnitCents <= 0) return 0;
  return Math.max(0, Math.floor((1 - unitCents / baseUnitCents) * 100));
}

export function Pricing() {
  const packs = [...CREDIT_PACKS].sort((a, b) => a.credits - b.credits);
  const base = packs[0] ? packUnitPriceCents(packs[0]) : 0;

  return (
    <section
      id="precos"
      aria-labelledby="precos-title"
      className="scroll-mt-20 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          id="precos-title"
          eyebrow="Pacotes e preços"
          title="Sem mensalidade. Você paga por produto."
          description={
            <>
              <strong className="font-semibold text-foreground">
                1 crédito = 1 produto personalizado.
              </strong>{" "}
              30 agendas iguais para uma formatura? Também é 1 crédito.
            </>
          }
        />

        <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-stretch">
          {packs.map((pack) => {
            const unit = packUnitPriceCents(pack);
            const discount = packDiscountPercent(unit, base);
            const highlighted = pack.highlighted === true;
            return (
              <li
                key={pack.key}
                data-pack={pack.key}
                className={cn(
                  "relative flex flex-col gap-4 rounded-2xl border bg-card p-5",
                  highlighted
                    ? "order-first border-primary shadow-[0_18px_40px_-20px_var(--primary)] ring-1 ring-primary sm:order-none lg:-my-3 lg:py-8"
                    : "border-border/80",
                )}
              >
                {highlighted ? (
                  <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                    <Star className="size-3 fill-current" aria-hidden="true" />
                    Mais vendido
                  </span>
                ) : null}
                <div className="flex items-baseline justify-between gap-2 lg:flex-col lg:items-start">
                  <h3 className="font-display text-2xl font-medium">
                    {formatNumber(pack.credits, 0)}{" "}
                    <span className="text-base text-muted-foreground">
                      créditos
                    </span>
                  </h3>
                  {discount > 0 ? (
                    <span className="rounded-full bg-[var(--sage)]/35 px-2 py-0.5 text-xs font-semibold text-[var(--sage-deep)]">
                      −{discount}% por produto
                    </span>
                  ) : null}
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 lg:flex-col lg:items-stretch lg:gap-4">
                  <div>
                    <p className="text-3xl font-bold tracking-tight">
                      {formatBRLShort(pack.priceCents)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatBRL(Math.round(unit))} por produto
                    </p>
                  </div>
                  <Link
                    href={`${BUY_CREDITS_HREF}?pacote=${pack.key}`}
                    className={cn(
                      ctaClass("md", highlighted ? "primary" : "outline"),
                      "w-32 lg:w-full",
                    )}
                    aria-label={`Comprar pacote de ${pack.credits} créditos por ${formatBRLShort(pack.priceCents)}`}
                  >
                    Comprar
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>

        <ul className="mx-auto mt-10 grid max-w-3xl gap-3 text-sm text-muted-foreground sm:grid-cols-3">
          {[
            "Créditos não expiram",
            "Pix ou cartão pelo Mercado Pago",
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
      </div>
    </section>
  );
}
