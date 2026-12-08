import { LOW_BALANCE_THRESHOLD } from "@capaki/domain";
import { getBalance, getStoreTrial } from "@capaki/orders";
import { cn } from "cn";
import type { Metadata } from "next";
import { PlanNotice } from "@/components/panel/plan-notice";
import { TrialNotice } from "@/components/panel/trial-notice";
import { requireSeller } from "@/lib/auth/session";
import { getPlanView } from "@/lib/billing/subscription";
import { getStatement } from "@/lib/credits/statement";
import { formatDateTime } from "../pedidos/_components/format";
import { PlanSection } from "./_components/plan-section";
import { SavingsCalculator } from "./_components/savings-calculator";

export const metadata: Metadata = { title: "Créditos" };

export default async function CreditsPage() {
  const { store, email } = await requireSeller();
  const [balance, statement, plan, trial] = await Promise.all([
    getBalance(store.id),
    getStatement(store.id),
    getPlanView(store.id),
    getStoreTrial(store.id),
  ]);
  const low = balance.available <= LOW_BALANCE_THRESHOLD;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Créditos</h1>

      <PlanNotice view={plan} showManageLink={false} />
      <TrialNotice trial={trial} showPlansLink={false} />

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
              Saldo baixo: suba de plano para não deixar pedidos em espera (a
              diferença de créditos entra na hora).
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

      <PlanSection view={plan} email={email} />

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
          <li>
            Créditos que sobram no mês continuam com você. Correções são grátis.
          </li>
        </ul>
      </section>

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
