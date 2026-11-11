// Aviso no painel (Início e Créditos) quando a mensalidade foi recusada (§5.5): a loja segue no ar,
// o Mercado Pago tenta de novo e a vendedora troca o cartão para não ficar sem os créditos do mês.
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { PlanView } from "@/lib/billing/subscription";

export function PlanNotice({
  view,
  showManageLink = true,
}: {
  view: Pick<PlanView, "state" | "card">;
  /** No Início leva para Créditos; na própria tela de Créditos não precisa. */
  showManageLink?: boolean;
}) {
  if (view.state !== "past_due") return null;
  return (
    <section
      className="flex flex-col gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-4 text-rose-950 sm:flex-row sm:items-center sm:p-5 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100"
      data-testid="plan-past-due"
    >
      <CircleAlert className="size-5 shrink-0" aria-hidden />
      <p className="flex-1 text-sm">
        <strong>Não conseguimos cobrar sua mensalidade.</strong> A cobrança
        {view.card ? ` no cartão ${view.card}` : ""} foi recusada. O Mercado
        Pago vai tentar de novo; troque o cartão para não ficar sem os créditos
        do mês. Sua loja continua no ar com os créditos que você tem.
      </p>
      {showManageLink && (
        <Link
          href="/painel/creditos#plano"
          className={buttonVariants({ size: "lg", className: "h-11" })}
        >
          Trocar o cartão
        </Link>
      )}
    </section>
  );
}
