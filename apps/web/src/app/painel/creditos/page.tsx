import {
  CREDIT_PACKS,
  formatBrl,
  LOW_BALANCE_THRESHOLD,
  packDiscountPercent,
  packUnitPriceDisplayCents,
} from "@capaki/domain";
import { getBalance, getPayment } from "@capaki/orders";
import { cn } from "cn";
import { CheckCircle2, CircleAlert, Hourglass, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { AutoRenewNotice } from "@/components/panel/auto-renew-notice";
import { Button } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { getAutoRenewView } from "@/lib/credits/auto-renew";
import { readChosenPack } from "@/lib/credits/chosen-pack";
import { getStatement } from "@/lib/credits/statement";
import { paymentSimulationEnabled } from "@/lib/payments";
import { formatDateTime } from "../pedidos/_components/format";
import { AutoRenewSection } from "./_components/auto-renew-section";
import { SavingsCalculator } from "./_components/savings-calculator";
import { SimulatePayment } from "./_components/simulate-payment";
import { purchaseAction } from "./actions";

export const metadata: Metadata = { title: "Créditos" };

const RETURN_MESSAGES = {
  sucesso: {
    icon: CheckCircle2,
    tone: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
    text: "Pagamento recebido! Os créditos entram assim que o Mercado Pago confirmar (normalmente em segundos).",
  },
  pendente: {
    icon: Hourglass,
    tone: "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100",
    text: "Pagamento em processamento. No Pix, os créditos entram assim que o pagamento cair.",
  },
  falha: {
    icon: CircleAlert,
    tone: "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100",
    text: "O pagamento não foi concluído. Nenhum valor foi cobrado; tente de novo quando quiser.",
  },
  erro: {
    icon: CircleAlert,
    tone: "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100",
    text: "Não conseguimos abrir o pagamento agora. Tente de novo em instantes.",
  },
} as const;

type ReturnKey = keyof typeof RETURN_MESSAGES;

export default async function CreditsPage(
  props: PageProps<"/painel/creditos">,
) {
  const { store } = await requireSeller();
  const sp = await props.searchParams;
  const result = typeof sp.pagamento === "string" ? sp.pagamento : undefined;
  const paymentId =
    typeof sp.id === "string" && /^[0-9a-f-]{36}$/i.test(sp.id)
      ? sp.id
      : undefined;
  const chosen = await readChosenPack(sp.pacote);
  const [balance, statement, payment, autoRenew] = await Promise.all([
    getBalance(store.id),
    getStatement(store.id),
    paymentId ? getPayment(store.id, paymentId) : Promise.resolve(null),
    getAutoRenewView(store.id, chosen?.key),
  ]);
  const banner =
    result && result in RETURN_MESSAGES
      ? RETURN_MESSAGES[result as ReturnKey]
      : null;
  const low = balance.available <= LOW_BALANCE_THRESHOLD;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Créditos</h1>

      {payment?.status === "approved" ? (
        <Banner
          {...RETURN_MESSAGES.sucesso}
          text={`Pagamento aprovado: ${payment.credits} créditos adicionados ao seu saldo.`}
        />
      ) : banner && result !== "simulado" ? (
        <Banner {...banner} />
      ) : null}
      {result === "simulado" &&
        payment?.status === "pending" &&
        paymentSimulationEnabled() && (
          <SimulatePayment
            paymentId={payment.id}
            label={`${payment.credits} créditos (${formatBrl(payment.amountCents)})`}
          />
        )}

      <AutoRenewNotice view={autoRenew} showManageLink={false} />
      {/* Acabou de ligar no checkout: o próximo passo é o cartão, então o bloco sobe. */}
      {autoRenew.state === "needs_card" && (
        <AutoRenewSection view={autoRenew} />
      )}

      <section
        className={cn(
          "grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border",
          low && "border-amber-300 dark:border-amber-800",
        )}
        aria-label="Saldo"
      >
        <div
          className={cn(
            "flex flex-col gap-1 bg-card p-4",
            low && "bg-amber-50 dark:bg-amber-950",
          )}
        >
          <span className="text-sm text-muted-foreground">Disponíveis</span>
          <span
            className="text-3xl font-semibold tabular-nums"
            data-testid="available-credits"
          >
            {balance.available}
          </span>
          {low && (
            <span className="text-xs text-amber-800 dark:text-amber-200">
              Saldo baixo: recarregue para não deixar pedidos em espera.
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-sm text-muted-foreground">Reservados</span>
          <span className="text-3xl font-semibold tabular-nums text-muted-foreground">
            {balance.reserved}
          </span>
          <span className="text-xs text-muted-foreground">
            Em pedidos aguardando a sua aprovação.
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-xl bg-muted/60 p-4 text-sm">
        <h2 className="font-medium">O que é um crédito?</h2>
        <p>
          Cada crédito ={" "}
          <strong>um produto personalizado pronto para imprimir</strong>: a
          capa, os textos e todas as opções escolhidas pela cliente.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>30 agendas iguais (quantidade 30) = 1 crédito.</li>
          <li>2 agendas que só mudam a cor do ano = 2 créditos.</li>
          <li>
            O crédito só é usado quando você aprova o pedido. Recusou? Ele
            volta.
          </li>
          <li>Créditos não expiram. Correções são grátis.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Pacotes</h2>
        {/* Um formulário só: o botão clicado manda o pacote; a opção de renovação vale para qualquer um. */}
        <form action={purchaseAction} className="flex flex-col gap-3">
          {autoRenew.showCheckoutOptIn && (
            <label
              className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 text-sm"
              data-testid="auto-renew-opt-in"
            >
              <input
                type="checkbox"
                name="autoRenew"
                defaultChecked
                className="mt-0.5 size-5 shrink-0 accent-primary"
              />
              <span className="flex flex-col gap-1">
                <span className="font-medium">
                  Renovar automaticamente quando os créditos estiverem acabando
                </span>
                <span className="text-muted-foreground">
                  Você recebe um aviso 24 horas antes de cada renovação e pode
                  desativar quando quiser. Depois do pagamento, cadastre o
                  cartão da renovação aqui mesmo.
                </span>
              </span>
            </label>
          )}
          <ul
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
            data-testid="credit-packs"
          >
            {CREDIT_PACKS.map((pack) => (
              <li
                key={pack.key}
                id={`pacote-${pack.key}`}
                className={cn(
                  "relative flex scroll-mt-24 flex-col gap-3 rounded-xl border bg-card p-4",
                  (chosen ? chosen.key === pack.key : pack.highlighted) &&
                    "border-primary shadow-sm ring-1 ring-primary",
                )}
              >
                {chosen?.key === pack.key ? (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                    <Sparkles className="size-3" aria-hidden /> Você escolheu
                    este
                  </span>
                ) : pack.highlighted && !chosen ? (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                    <Sparkles className="size-3" aria-hidden /> Melhor
                    custo-benefício
                  </span>
                ) : null}
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex flex-col">
                    <span className="text-xl font-semibold">{pack.name}</span>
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
                  {packDiscountPercent(pack) > 0 && (
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                      Economize {packDiscountPercent(pack)}%
                    </span>
                  )}
                </span>
                <Button
                  type="submit"
                  name="packKey"
                  value={pack.key}
                  size="lg"
                  variant={
                    (chosen ? chosen.key === pack.key : pack.highlighted)
                      ? "default"
                      : "outline"
                  }
                  className="h-11 w-full"
                >
                  Comprar {pack.credits.toLocaleString("pt-BR")}
                </Button>
              </li>
            ))}
          </ul>
        </form>
        <p className="text-xs text-muted-foreground">
          Pagamento por Pix ou cartão no Mercado Pago. Os créditos entram
          automaticamente após a confirmação. Pedidos em espera são liberados na
          ordem de chegada.
        </p>
      </section>

      {autoRenew.state !== "needs_card" &&
      (!autoRenew.showCheckoutOptIn || autoRenew.enabled) ? (
        <AutoRenewSection view={autoRenew} />
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Quanto tempo você economiza?</h2>
        <SavingsCalculator />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Extrato</h2>
        {statement.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhuma movimentação ainda.
          </p>
        ) : (
          <ul
            className="divide-y rounded-xl border bg-card"
            data-testid="statement"
          >
            {statement.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium">{e.label}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {formatDateTime(e.createdAt)}
                    {e.detail ? ` · ${e.detail}` : ""}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span
                    className={cn(
                      "text-sm font-semibold tabular-nums",
                      e.availableDelta > 0 &&
                        "text-emerald-700 dark:text-emerald-400",
                      e.availableDelta < 0 && "text-foreground",
                      e.availableDelta === 0 && "text-muted-foreground",
                    )}
                  >
                    {e.availableDelta > 0
                      ? `+${e.availableDelta}`
                      : e.availableDelta === 0
                        ? "—"
                        : e.availableDelta}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    disp. {e.availableAfter}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Banner({
  icon: Icon,
  tone,
  text,
}: {
  icon: typeof CheckCircle2;
  tone: string;
  text: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 text-sm",
        tone,
      )}
      role="status"
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>{text}</p>
    </div>
  );
}
