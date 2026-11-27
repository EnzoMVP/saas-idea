"use client";

// Primeira assinatura (§5.4.1): escolhe o plano mensal, aplica o cupom de criadora e paga no cartão.
// O cartão fica com o Mercado Pago, que cobra as próximas mensalidades (assinatura).
import { winbackIntroPriceCents } from "@capaki/domain";
import { cn } from "cn";
import { BadgePercent, LockIcon, Sparkles } from "lucide-react";
import { useState } from "react";
import { CardBrick, type CardEntry } from "@/components/billing/card-brick";
import type { PlanPackView } from "@/lib/billing/subscription";
import { subscribeAction } from "../actions";
import { CouponField } from "./coupon-field";

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function SubscribeForm({
  packs,
  initialKey,
  chosenFromLanding,
  coupon,
  cardEntry,
  email,
  offer,
}: {
  packs: PlanPackView[];
  initialKey: string;
  /** O plano veio escolhido da landing (selo "Você escolheu"). */
  chosenFromLanding: boolean;
  coupon: { code: string; error: string | null };
  cardEntry: CardEntry | null;
  email: string | null;
  /** Oferta de volta (§5.4.3): desconto no primeiro mês, já aplicado (o servidor confere de novo). */
  offer: { percent: number; until: string } | null;
}) {
  const [packKey, setPackKey] = useState(initialKey);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState(coupon.error);
  const [couponKey, setCouponKey] = useState(0);
  const pack = packs.find((p) => p.key === packKey) ?? packs[0];
  if (!pack) return null;
  const firstCents = offer
    ? winbackIntroPriceCents(pack.priceCents)
    : pack.priceCents;
  const firstPrice = brl(firstCents);

  return (
    <div className="mt-6 grid min-w-0 grid-cols-1 gap-4">
      {offer ? (
        <p
          className="flex items-start gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900"
          data-testid="winback-offer"
        >
          <BadgePercent className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>{offer.percent}% de desconto no primeiro mês</strong> já
            aplicado, em qualquer plano. Vale até {offer.until}.
          </span>
        </p>
      ) : null}
      <CouponField
        key={couponKey}
        initialCode={coupon.code}
        initialError={couponError}
        onAppliedChange={setAppliedCoupon}
      />

      <fieldset
        className="grid min-w-0 grid-cols-1 gap-3"
        data-testid="first-packs"
      >
        <legend className="sr-only">Plano</legend>
        {packs.map((p) => {
          const on = p.key === packKey;
          return (
            <label
              key={p.key}
              id={`pacote-${p.key}`}
              className={cn(
                "relative flex cursor-pointer scroll-mt-24 items-start gap-3 rounded-2xl border bg-background p-4",
                on && "border-primary shadow-sm ring-1 ring-primary",
              )}
            >
              {(chosenFromLanding && p.key === initialKey) ||
              (!chosenFromLanding && p.highlighted) ? (
                <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                  <Sparkles className="size-3" aria-hidden />
                  {chosenFromLanding ? "Você escolheu" : "Melhor escolha"}
                </span>
              ) : null}
              <input
                type="radio"
                name="plan"
                value={p.key}
                checked={on}
                onChange={() => setPackKey(p.key)}
                className="mt-1 size-5 shrink-0 accent-primary"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-semibold">{p.name}</span>
                  {offer ? (
                    <span className="flex flex-col items-end text-right">
                      <span className="text-lg font-semibold whitespace-nowrap tabular-nums">
                        {brl(winbackIntroPriceCents(p.priceCents))}
                        <span className="text-sm font-normal text-muted-foreground">
                          {" "}
                          no 1º mês
                        </span>
                      </span>
                      <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        depois {p.price}/mês
                      </span>
                    </span>
                  ) : (
                    <span className="text-lg font-semibold whitespace-nowrap tabular-nums">
                      {p.price}
                      <span className="text-sm font-normal text-muted-foreground">
                        /mês
                      </span>
                    </span>
                  )}
                </span>
                <span className="text-sm text-muted-foreground">
                  <strong className="font-semibold text-foreground">
                    {p.unitPrice} por produto
                  </strong>{" "}
                  · {p.credits.toLocaleString("pt-BR")} créditos todo mês
                  {p.discount > 0 ? (
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-primary">
                      Economize {p.discount}%
                    </span>
                  ) : null}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="grid min-w-0 grid-cols-1 gap-3 rounded-2xl border bg-background p-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-semibold">Pagamento no cartão</h2>
          <p className="text-sm text-muted-foreground">
            Hoje: <strong>{firstPrice}</strong>
            {offer ? ` (${offer.percent}% de desconto)` : ""} e {pack.credits}{" "}
            créditos
            {appliedCoupon ? " + o bônus do cupom" : ""} entram na sua loja.
            Depois, {pack.price} todo mês na mesma data, com mais {pack.credits}{" "}
            créditos. Os créditos que sobram continuam com você.
          </p>
        </div>
        {cardEntry ? (
          <CardBrick
            key={pack.key}
            entry={cardEntry}
            amountCents={firstCents}
            email={email}
            submitLabel={
              offer
                ? `Assinar ${pack.name} · ${firstPrice} no 1º mês`
                : `Assinar ${pack.name} · ${pack.price}/mês`
            }
            note="Dados protegidos pelo Mercado Pago. Cancele quando quiser no painel."
            onCard={async (card) => {
              const res = await subscribeAction({
                packKey: pack.key,
                coupon: appliedCoupon ?? undefined,
                card,
              });
              if (res.couponError) {
                setAppliedCoupon(null);
                setCouponError(res.couponError);
                setCouponKey((k) => k + 1);
              }
              return res;
            }}
          />
        ) : (
          <p className="text-sm text-destructive">
            Pagamentos indisponíveis no momento. Tente mais tarde.
          </p>
        )}
      </div>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Plano mensal no cartão de crédito, cobrado pelo Mercado Pago todo mês na
        mesma data. Sem fidelidade: cancele quando quiser no painel, e a loja
        continua no ar com os créditos que você tiver.
      </p>
    </div>
  );
}
