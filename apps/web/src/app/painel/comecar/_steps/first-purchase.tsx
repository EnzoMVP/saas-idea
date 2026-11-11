// Primeira assinatura (§5.4.1): a loja só é criada depois do plano pago. Planos mensais + cartão e o
// estado "Aguardando pagamento".
import { CREDIT_PACKS, formatBrl } from "@capaki/domain";
import type { PaymentRow } from "@capaki/orders";
import { cn } from "cn";
import { CircleAlert, Hourglass } from "lucide-react";
import Link from "next/link";
import { cardEntry, planPackView } from "@/lib/credits/auto-renew";
import { SimulatePayment } from "../../creditos/_components/simulate-payment";
import { simulateFirstPurchaseAction } from "../actions";
import { PaymentRefresh } from "./payment-refresh";
import { SubscribeForm } from "./subscribe-form";

const steps = ["Plano", "Pagamento", "Sua loja"] as const;

/** 1 Plano · 2 Pagamento · 3 Sua loja. */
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
  const packs = [...CREDIT_PACKS]
    .sort((a, b) => a.credits - b.credits)
    .map((p) => planPackView(p.key));
  const initialKey =
    (chosenKey && packs.find((p) => p.key === chosenKey)?.key) ??
    packs.find((p) => p.highlighted)?.key ??
    packs[0]?.key ??
    "p80";
  return (
    <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-7">
      <h1 className="text-2xl font-bold tracking-tight">
        Escolha seu plano mensal
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Todo mês você recebe os créditos do plano. Cada crédito = 1 produto
        personalizado pronto para imprimir. Depois do pagamento você cria a sua
        loja e os créditos já entram nela.
      </p>
      <SubscribeForm
        packs={packs}
        initialKey={initialKey}
        chosenFromLanding={chosenKey !== null && chosenKey === initialKey}
        coupon={coupon}
        cardEntry={cardEntry()}
      />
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
            Plano mensal · {payment.credits.toLocaleString("pt-BR")} créditos
            {payment.couponBonusCredits > 0
              ? ` + ${payment.couponBonusCredits} de bônus (cupom ${payment.couponCode})`
              : ""}{" "}
            · {formatBrl(payment.amountCents)}/mês
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm">
        Assim que o Mercado Pago confirmar o pagamento no cartão, esta tela
        atualiza sozinha e você cria a sua loja. Costuma levar poucos segundos.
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
          Escolher outro plano
        </Link>
      </div>
    </section>
  );
}
