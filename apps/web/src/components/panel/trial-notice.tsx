// Aviso do mês grátis por convite (§5.4.4) no Início e em Créditos: quanto falta para começar ou para acabar, e o
// que acontece depois (sem plano, a loja continua no ar e os pedidos novos ficam em espera).
import type { StoreTrialView } from "@capaki/orders";
import { GiftIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ddmm = (d: Date) =>
  d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

export function TrialNotice({
  trial,
  showPlansLink = true,
}: {
  trial: StoreTrialView | null;
  /** Na própria tela de Créditos o link para os planos não precisa. */
  showPlansLink?: boolean;
}) {
  if (!trial) return null;
  let text: React.ReactNode;
  let action: { href: string; label: string } | null = null;
  let warn = false;
  switch (trial.status) {
    case "setting_up":
      text = (
        <>
          <strong>Seu mês grátis começa quando a loja ficar pronta.</strong>{" "}
          Termine o passo a passo (com um produto) até {ddmm(trial.expiresAt)}:
          aí entram os {trial.credits} créditos.
        </>
      );
      action = { href: "/painel/comecar", label: "Continuar montando" };
      break;
    case "trial":
      text = (
        <>
          <strong>
            Mês grátis:{" "}
            {trial.daysLeft === 1
              ? "falta 1 dia"
              : `faltam ${trial.daysLeft} dias`}
          </strong>{" "}
          (até {trial.endsAt ? ddmm(trial.endsAt) : ""}). Para continuar
          recebendo pedidos depois, escolha um plano. Se assinar antes, o que
          sobrar dos créditos continua com você.
        </>
      );
      action = showPlansLink
        ? { href: "/painel/creditos#plano", label: "Ver planos" }
        : null;
      break;
    case "ended":
      warn = true;
      text = (
        <>
          <strong>Seu mês grátis acabou.</strong> A loja continua no ar, mas os
          pedidos novos ficam em espera até você escolher um plano.
        </>
      );
      action = showPlansLink
        ? { href: "/painel/creditos#plano", label: "Escolher plano" }
        : null;
      break;
    case "expired":
      warn = true;
      text = (
        <>
          <strong>Seu convite venceu antes da loja ficar pronta.</strong> Para
          receber pedidos, escolha um plano.
        </>
      );
      action = showPlansLink
        ? { href: "/painel/creditos#plano", label: "Escolher plano" }
        : null;
      break;
    default:
      return null;
  }
  return (
    <section
      className={cn(
        "flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:p-5",
        warn
          ? "border border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
          : "bg-primary/10",
      )}
      data-testid="trial-notice"
    >
      <GiftIcon
        className={cn("size-5 shrink-0", !warn && "text-primary")}
        aria-hidden
      />
      <p className="flex-1 text-sm">{text}</p>
      {action ? (
        <Link
          href={action.href}
          className={buttonVariants({ size: "lg", className: "h-11" })}
        >
          {action.label}
        </Link>
      ) : null}
    </section>
  );
}
