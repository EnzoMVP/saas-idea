import type { Metadata } from "next";
import Link from "next/link";
import { withNext } from "@/lib/auth/redirect";
import { GoogleButton, OrDivider } from "../_components/google-button";
import { InAppBanner } from "../_components/in-app-banner";
import { authPageContext } from "../_lib/context";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({
  searchParams,
}: PageProps<"/entrar">) {
  const { voltar } = await searchParams;
  const ctx = await authPageContext(voltar);

  return (
    <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-foreground/5 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight">Que bom te ver!</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Entre para ver seus pedidos e cuidar da sua loja.
      </p>

      <div className="mt-6">
        {ctx.inApp ? (
          <InAppBanner app={ctx.inApp} android={ctx.android} />
        ) : null}
        {ctx.showGoogle ? (
          <>
            <GoogleButton next={ctx.next} label="Entrar com Google" />
            <OrDivider />
          </>
        ) : null}
        <LoginForm next={ctx.next} />
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Ainda não tem loja?{" "}
        <Link
          href={withNext("/cadastro", ctx.next)}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Criar conta grátis
        </Link>
      </p>
    </div>
  );
}
