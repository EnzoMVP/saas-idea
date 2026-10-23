import type { Metadata } from "next";
import Link from "next/link";
import {
  InvalidTokenNotice,
  NewPasswordForm,
  RequestResetForm,
} from "./reset-forms";

export const metadata: Metadata = { title: "Recuperar senha" };

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/recuperar-senha">) {
  const { token, error } = await searchParams;
  const validToken = typeof token === "string" && token.length > 0 && !error;

  return (
    <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-foreground/5 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight">
        {validToken ? "Crie uma senha nova" : "Esqueceu a senha?"}
      </h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        {validToken
          ? "Escolha uma senha que você vai lembrar."
          : "Sem problema. Mandamos um link para o seu e-mail."}
      </p>
      {validToken ? (
        <NewPasswordForm token={token} />
      ) : error ? (
        <InvalidTokenNotice />
      ) : (
        <RequestResetForm />
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Lembrou?{" "}
        <Link
          href="/entrar"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Voltar para o login
        </Link>
      </p>
    </div>
  );
}
