import type { Metadata } from "next";
import Link from "next/link";
import { withNext } from "@/lib/auth/redirect";
import { readChosenPack } from "@/lib/credits/chosen-pack";
import { InviteNotice } from "../_components/invite-notice";
import { authPageContext } from "../_lib/context";
import { LeadForm } from "./lead-form";

export const metadata: Metadata = { title: "Começar" };

/** Primeira tela depois de "comprar" um pacote: e-mail e WhatsApp, antes da conta e do pagamento (§5.4.1). */
export default async function LeadPage({
  searchParams,
}: PageProps<"/comecar">) {
  const { voltar, pacote, origem } = await searchParams;
  const fromDemo = origem === "loja-demo";
  const ctx = await authPageContext(voltar);
  const pack = await readChosenPack(pacote);

  return (
    <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-foreground/5 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight">Crie sua loja</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {fromDemo
          ? "Sua loja fica assim, com as suas capas e os seus produtos. Comece pelo seu e-mail e WhatsApp: é por eles que a gente fala com você."
          : pack
            ? `Você escolheu o plano ${pack.name}. Primeiro, seu e-mail e WhatsApp: é por eles que a gente fala com você.`
            : "Comece pelo seu e-mail e WhatsApp: é por eles que a gente fala com você. Depois você cria a conta e escolhe o plano."}
      </p>
      <InviteNotice />
      <div className="mt-6">
        <LeadForm
          next={ctx.next}
          packKey={pack?.key ?? null}
          origin={fromDemo ? "loja-demo" : null}
        />
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link
          href={withNext("/entrar", ctx.next)}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Entrar
        </Link>
      </p>
    </div>
  );
}
