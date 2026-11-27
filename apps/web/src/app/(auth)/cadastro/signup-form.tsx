"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useAuthTurnstile } from "@/components/auth/auth-turnstile";
import {
  FormError,
  PasswordField,
  TextField,
  WhatsappField,
} from "@/components/panel/form";
import { Button } from "@/components/ui/button";
import { authClient, authErrorMessage } from "@/lib/auth/client";
import { formatWhatsapp, normalizeWhatsapp } from "@/lib/panel/whatsapp";

export function SignupForm({
  next,
  lead,
}: {
  next: string;
  /** Contato deixado em /comecar: já vem preenchido. */
  lead: { email: string; whatsapp: string };
}) {
  const router = useRouter();
  const [whatsapp, setWhatsapp] = useState(formatWhatsapp(lead.whatsapp));
  const [errors, setErrors] = useState<{
    form?: string;
    whatsapp?: string;
    password?: string;
  }>({});
  const [pending, setPending] = useState(false);
  const captcha = useAuthTurnstile("signup");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password") ?? "");
    const normalized = normalizeWhatsapp(whatsapp);
    const nextErrors: typeof errors = {};
    if (!normalized)
      nextErrors.whatsapp = "Confira o número com DDD. Ex.: (11) 99999-8888";
    if (password.length < 8)
      nextErrors.password = "Use pelo menos 8 caracteres.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !normalized) return;

    setPending(true);
    const { error } = await authClient.signUp.email({
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      password,
      whatsapp: normalized,
      fetchOptions: { headers: await captcha.headers() },
    });
    captcha.reset();
    if (error) {
      setErrors({ form: authErrorMessage(error) });
      setPending(false);
      return;
    }
    router.replace(next === "/painel" ? "/painel/comecar" : next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate={false}>
      <FormError message={errors.form ?? null} />
      <TextField
        label="Seu nome"
        name="name"
        autoComplete="name"
        placeholder="Ana Souza"
        required
        maxLength={80}
      />
      <TextField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="voce@exemplo.com"
        defaultValue={lead.email}
        required
      />
      <WhatsappField
        value={whatsapp}
        onValueChange={setWhatsapp}
        required
        error={errors.whatsapp}
        hint="Suas clientes vão falar com você por ele."
      />
      <PasswordField
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        error={errors.password}
        hint="Pelo menos 8 caracteres."
      />
      {captcha.element}
      <Button
        type="submit"
        className="mt-1 h-12 rounded-xl text-base font-semibold"
        disabled={pending}
      >
        {pending ? "Criando sua conta..." : "Criar minha conta"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Ao criar a conta você concorda com os{" "}
        <Link href="/termos" className="underline underline-offset-2">
          Termos de Uso
        </Link>{" "}
        e a{" "}
        <Link href="/privacidade" className="underline underline-offset-2">
          Política de Privacidade
        </Link>
        .
      </p>
    </form>
  );
}
