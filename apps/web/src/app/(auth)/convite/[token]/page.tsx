// Link do convite de mês grátis (spec §5.4.4): explica o que ela ganha e leva ao contato/cadastro. Não mostra
// para quem é o convite (o link pode ser repassado; vale para uma conta só).
import { TRIAL_CREDITS, TRIAL_DAYS, TRIAL_INVITE_DAYS } from "@capaki/domain";
import { findTrialInviteForLink } from "@capaki/orders";
import { CheckIcon, GiftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Convite: um mês grátis",
  description:
    "Você ganhou um mês grátis na Capricha: sua loja de papelaria personalizada com o PDF pronto para imprimir.",
  robots: { index: false },
};

export default async function InvitePage({
  params,
}: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const found = await findTrialInviteForLink(token);

  if (!found || found.state === "closed")
    return (
      <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-foreground/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">
          {found ? "Esse convite não vale mais" : "Convite não encontrado"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {found
            ? `O convite vale ${TRIAL_INVITE_DAYS} dias para a loja ficar pronta, ou foi cancelado. Peça um novo para quem te mandou o link.`
            : "Confira se o link está completo, do jeito que você recebeu."}
        </p>
        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "mt-6 h-12 w-full rounded-xl text-base font-semibold",
          )}
        >
          Conhecer a Capricha
        </Link>
      </div>
    );

  const items = [
    `${TRIAL_DAYS} dias grátis, sem cartão`,
    `${TRIAL_CREDITS} créditos: até ${TRIAL_CREDITS} produtos personalizados`,
    "O mês só começa quando sua loja estiver pronta",
    "Depois, se gostar, você escolhe um plano. Se não, nada é cobrado",
  ];
  return (
    <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-foreground/5 sm:p-8">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <GiftIcon className="size-6" aria-hidden />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">
        Você ganhou um mês grátis
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Monte sua loja de papelaria personalizada: a cliente escolhe o modelo e
        personaliza, e você recebe o pedido com o PDF pronto para imprimir.
      </p>
      <ul className="mt-5 grid gap-2.5">
        {items.map((t) => (
          <li key={t} className="flex gap-2.5 text-sm">
            <CheckIcon
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden
            />
            {t}
          </li>
        ))}
      </ul>
      {found.state === "used" ? (
        <p className="mt-5 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          Este convite já foi usado. Se foi você, entre na sua conta para
          continuar.
        </p>
      ) : null}
      <a
        href={`/convite/${token}/aceitar`}
        className={cn(
          buttonVariants(),
          "mt-6 h-12 w-full rounded-xl text-base font-semibold",
        )}
      >
        {found.state === "used" ? "Entrar e continuar" : "Quero meu mês grátis"}
      </a>
      {found.state === "open" ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Monte a loja até{" "}
          {found.expiresAt.toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            timeZone: "America/Sao_Paulo",
          })}{" "}
          para usar o convite.
        </p>
      ) : null}
    </div>
  );
}
