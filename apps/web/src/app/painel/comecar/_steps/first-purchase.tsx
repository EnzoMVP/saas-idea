// Primeira compra (§5.4.1): a loja só é criada depois do pacote pago. Pacotes + "Renovar automaticamente"
// (já marcada) e o estado "Aguardando pagamento".
import {
  AUTO_RENEW_OPT_IN_DEFAULT,
  CREDIT_PACKS,
  formatBrl,
  packDiscountPercent,
  packUnitPriceDisplayCents,
} from "@capaki/domain";
import type { PaymentRow } from "@capaki/orders";
import { cn } from "cn";
import { CircleAlert, Hourglass, LockIcon, Sparkles } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SimulatePayment } from "../../creditos/_components/simulate-payment";
import { firstPurchaseAction, simulateFirstPurchaseAction } from "../actions";
import { CouponField } from "./coupon-field";
import { PaymentRefresh } from "./payment-refresh";

const steps = ["Pacote", "Pagamento", "Sua loja"] as const;

/** 1 Pacote · 2 Pagamento · 3 Sua loja. */
export function PurchaseSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Etapas">
      {steps.map((label, i) => {
        const n = i + 1;
        return (
          <li
            key={label}
            aria-current={n === current ? "step" : undefined}
            className="flex min-w-0 flex-col gap-1.5"
          >
            <span
              className={cn(
                "h-2 rounded-full bg-muted-foreground/15",
                n < current && "bg-primary/50",
                n === current && "bg-primary ring-2 ring-primary/25",
              )}
            />
            <span
              className={cn(
                "truncate text-xs font-medium text-muted-foreground",
                n === current && "text-foreground",
              )}
            >
              {n}. {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function PurchaseNotice({
  tone,
  children,
}: {
  tone: "error" | "info";
  children: React.ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : Hourglass;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 text-sm",
        tone === "error"
          ? "border-rose-200 bg-rose-50 text-rose-950"
          : "border-sky-200 bg-sky-50 text-sky-950",
      )}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function ChoosePack({
  chosenKey,
  coupon,
}: {
  chosenKey: string | null;
  /** Cupom vindo do link da criadora (?cupom=) ou recusado ao pagar. */
  coupon: { code: string; error: string | null };
}) {
  const packs = [...CREDIT_PACKS].sort((a, b) => a.credits - b.credits);
  const selected = (key: string, highlighted?: boolean) =>
    chosenKey ? chosenKey === key : highlighted === true;
  return (
    <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-7">
      <h1 className="text-2xl font-bold tracking-tight">
        Escolha seu pacote de créditos
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Depois do pagamento você cria a sua loja e os créditos já entram nela.
        Cada crédito = 1 produto personalizado pronto para imprimir.
      </p>

      {/* Um formulário só: o botão clicado manda o pacote; a renovação vale para qualquer um. */}
      <form action={firstPurchaseAction} className="mt-6 grid gap-4">
        <CouponField initialCode={coupon.code} initialError={coupon.error} />
        <ul className="grid gap-3" data-testid="first-packs">
          {packs.map((pack) => {
            const on = selected(pack.key, pack.highlighted);
            const discount = packDiscountPercent(pack);
            return (
              <li
                key={pack.key}
                id={`pacote-${pack.key}`}
                className={cn(
                  "relative flex scroll-mt-24 flex-col gap-3 rounded-2xl border bg-background p-4",
                  on && "border-primary shadow-sm ring-1 ring-primary",
                )}
              >
                {chosenKey === pack.key || (!chosenKey && pack.highlighted) ? (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                    <Sparkles className="size-3" aria-hidden />
                    {chosenKey === pack.key
                      ? "Você escolheu"
                      : "Melhor escolha"}
                  </span>
                ) : null}
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex flex-col">
                    <span className="text-lg font-semibold">{pack.name}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {pack.credits.toLocaleString("pt-BR")} créditos
                    </span>
                  </span>
                  <span className="text-lg font-semibold tabular-nums">
                    {formatBrl(pack.priceCents)}
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {formatBrl(packUnitPriceDisplayCents(pack))} por produto
                  {discount > 0 ? (
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-primary">
                      Economize {discount}%
                    </span>
                  ) : null}
                </span>
                <Button
                  type="submit"
                  name="packKey"
                  value={pack.key}
                  size="lg"
                  variant={on ? "default" : "outline"}
                  className="mt-auto h-12 w-full rounded-xl text-base font-semibold"
                >
                  Comprar {pack.name}
                </Button>
              </li>
            );
          })}
        </ul>

        <label
          className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-background p-4 text-sm"
          data-testid="auto-renew-opt-in"
        >
          <input
            type="checkbox"
            name="autoRenew"
            defaultChecked={AUTO_RENEW_OPT_IN_DEFAULT}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span className="flex flex-col gap-1">
            <span className="font-medium">
              Renovar automaticamente quando os créditos estiverem acabando
            </span>
            <span className="text-muted-foreground">
              Você recebe um aviso 24 horas antes de cada renovação e pode
              desativar quando quiser. O cartão da renovação você cadastra
              depois, em Créditos.
            </span>
          </span>
        </label>

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Pagamento por Pix ou cartão no Mercado Pago. Créditos não expiram.
        </p>
      </form>
    </section>
  );
}

export function AwaitingPayment({
  payment,
  simulate,
}: {
  payment: PaymentRow;
  simulate: boolean;
}) {
  return (
    <section
      className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-7"
      data-testid="awaiting-payment"
    >
      <PaymentRefresh />
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
          <Hourglass className="size-5 animate-pulse" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">
            Aguardando pagamento
          </h1>
          <p className="text-sm text-muted-foreground">
            {payment.credits.toLocaleString("pt-BR")} créditos
            {payment.couponBonusCredits > 0
              ? ` + ${payment.couponBonusCredits} de bônus (cupom ${payment.couponCode})`
              : ""}{" "}
            · {formatBrl(payment.amountCents)}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm">
        Assim que o Mercado Pago confirmar, esta tela atualiza sozinha e você
        cria a sua loja. No Pix, isso acontece quando o pagamento cair.
      </p>
      {simulate ? (
        <div className="mt-4">
          <SimulatePayment
            paymentId={payment.id}
            label={`${payment.credits} créditos (${formatBrl(payment.amountCents)})`}
            action={simulateFirstPurchaseAction}
          />
        </div>
      ) : null}
      <div className="mt-4 text-center">
        <Link
          href="/painel/comecar?trocar=1"
          className="inline-flex h-11 items-center px-4 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Escolher outro pacote
        </Link>
      </div>
    </section>
  );
}
