// Aviso no painel (Início e Créditos) do plano mensal (§5.5): mensalidade agendada, em andamento ou
// recusada. A vendedora sempre vê o aviso antes de qualquer cobrança e pode cancelar dali.
import { CircleAlert, RefreshCw } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { AutoRenewView } from "@/lib/credits/auto-renew";
import { AutoRenewDisableButton } from "./auto-renew-disable-button";

export function AutoRenewNotice({
  view,
  showManageLink = true,
}: {
  view: AutoRenewView;
  /** No Início leva para Créditos; na própria tela de Créditos não precisa. */
  showManageLink?: boolean;
}) {
  if (view.pending) {
    const { pack, when, charging } = view.pending;
    return (
      <section
        aria-labelledby="auto-renew-notice-title"
        className="flex flex-col gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:p-5 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
        data-testid="auto-renew-notice"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-200/70 dark:bg-amber-900">
            <RefreshCw className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2
              id="auto-renew-notice-title"
              className="font-semibold leading-snug"
            >
              {charging
                ? "Cobrando sua mensalidade"
                : "Sua mensalidade vence em breve"}
            </h2>
            <p className="text-sm">
              {charging ? (
                <>
                  Estamos cobrando o plano <strong>{pack.name}</strong> (
                  {pack.credits} créditos, {pack.price})
                  {view.card ? ` no cartão ${view.card}` : ""}. Os créditos do
                  mês entram assim que o Mercado Pago confirmar.
                </>
              ) : (
                <>
                  Em <strong>{when}</strong> vamos cobrar o plano{" "}
                  <strong>{pack.name}</strong> ({pack.credits} créditos,{" "}
                  {pack.price}){view.card ? ` no cartão ${view.card}` : ""} e os
                  créditos do mês entram no seu saldo, somados aos que sobraram.
                  Quer trocar ou cancelar? Faça isso antes.
                </>
              )}
            </p>
          </div>
        </div>
        {!charging && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <AutoRenewDisableButton />
            {showManageLink && (
              <Link
                href="/painel/creditos#plano"
                className={buttonVariants({
                  variant: "ghost",
                  size: "lg",
                  className: "h-11",
                })}
              >
                Ver meu plano
              </Link>
            )}
          </div>
        )}
      </section>
    );
  }
  if (view.state === "failed")
    return (
      <section
        className="flex flex-col gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-4 text-rose-950 sm:flex-row sm:items-center sm:p-5 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100"
        data-testid="auto-renew-failed"
      >
        <CircleAlert className="size-5 shrink-0" aria-hidden />
        <p className="flex-1 text-sm">
          <strong>Não conseguimos cobrar sua mensalidade.</strong> A cobrança
          {view.card ? ` no cartão ${view.card}` : ""} foi recusada e o plano
          parou. Sua loja continua no ar com os créditos que você tem.
        </p>
        {showManageLink && (
          <Link
            href="/painel/creditos#plano"
            className={buttonVariants({ size: "lg", className: "h-11" })}
          >
            Resolver
          </Link>
        )}
      </section>
    );
  return null;
}
