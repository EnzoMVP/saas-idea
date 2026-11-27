"use client";
import { MailCheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { useAuthTurnstile } from "@/components/auth/auth-turnstile";
import { FormError, PasswordField, TextField } from "@/components/panel/form";
import { Button } from "@/components/ui/button";
import { authClient, authErrorMessage } from "@/lib/auth/client";

/** Passo 1: pede o e-mail e manda o link. */
export function RequestResetForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const captcha = useAuthTurnstile("reset");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "")
      .trim()
      .toLowerCase();
    setPending(true);
    setError(null);
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/recuperar-senha",
      fetchOptions: { headers: await captcha.headers() },
    });
    captcha.reset();
    setPending(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <div className="grid justify-items-center gap-3 py-2 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <MailCheckIcon className="size-6" />
        </span>
        <p className="font-semibold">Confira seu e-mail</p>
        <p className="text-sm text-muted-foreground">
          Se existir uma conta com <strong>{sentTo}</strong>, enviamos um link
          para criar uma senha nova. Ele vale por 1 hora. Olhe também a caixa de
          spam.
        </p>
        <Button
          variant="ghost"
          className="h-11 rounded-xl"
          onClick={() => setSentTo(null)}
        >
          Usar outro e-mail
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <FormError message={error} />
      <TextField
        label="E-mail da conta"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="voce@exemplo.com"
        required
      />
      {captcha.element}
      <Button
        type="submit"
        className="h-12 rounded-xl text-base font-semibold"
        disabled={pending}
      >
        {pending ? "Enviando..." : "Enviar link"}
      </Button>
    </form>
  );
}

/** Passo 2: veio do link do e-mail com ?token=... */
export function NewPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirm") ?? "");
    if (password.length < 8) {
      setError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("As duas senhas não são iguais.");
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await authClient.resetPassword({
      newPassword: password,
      token,
    });
    if (error) {
      setError(authErrorMessage(error));
      setPending(false);
      return;
    }
    toast.success("Senha trocada! Entre com a senha nova.");
    router.replace("/entrar");
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <FormError message={error} />
      <PasswordField
        label="Senha nova"
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="Pelo menos 8 caracteres."
      />
      <PasswordField
        label="Repita a senha nova"
        name="confirm"
        autoComplete="new-password"
        required
        minLength={8}
      />
      <Button
        type="submit"
        className="h-12 rounded-xl text-base font-semibold"
        disabled={pending}
      >
        {pending ? "Salvando..." : "Salvar senha nova"}
      </Button>
    </form>
  );
}

export function InvalidTokenNotice() {
  return (
    <div className="grid gap-4">
      <FormError message="Este link expirou ou já foi usado. Peça um novo abaixo." />
      <RequestResetForm />
      <Link href="/entrar" className="sr-only">
        Voltar para o login
      </Link>
    </div>
  );
}
