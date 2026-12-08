import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { withNext } from "@/lib/auth/redirect";
import { readLead } from "@/lib/leads";
import { GoogleButton, OrDivider } from "../_components/google-button";
import { InAppBanner } from "../_components/in-app-banner";
import { InviteNotice } from "../_components/invite-notice";
import { authPageContext } from "../_lib/context";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignupPage({
  searchParams,
}: PageProps<"/cadastro">) {
  const { voltar } = await searchParams;
  const ctx = await authPageContext(voltar);
  // O contato (e-mail e WhatsApp) vem antes de tudo (§5.4.1): sem ele, passa primeiro por /comecar.
  const lead = await readLead();
  if (!lead) redirect(withNext("/comecar", ctx.next));

  return (
    <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-foreground/5 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight">Crie sua loja</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Você manda o link da sua loja e o pedido chega com a arte pronta e o PDF
        no tamanho certo. Sem refazer capa e sem vai e vem no WhatsApp.
      </p>
      <InviteNotice />

      <div className="mt-6">
        {ctx.inApp ? (
          <InAppBanner app={ctx.inApp} android={ctx.android} />
        ) : null}
        {ctx.showGoogle ? (
          <>
            <GoogleButton
              next={ctx.next === "/painel" ? "/painel/comecar" : ctx.next}
              label="Continuar com Google"
            />
            <OrDivider />
          </>
        ) : null}
        <SignupForm next={ctx.next} lead={lead} />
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
