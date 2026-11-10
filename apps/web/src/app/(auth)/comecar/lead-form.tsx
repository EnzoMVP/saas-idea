"use client";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { FormError, TextField, WhatsappField } from "@/components/panel/form";
import { Button } from "@/components/ui/button";
import { type LeadFormState, saveLeadAction } from "./actions";

export function LeadForm({
  next,
  packKey,
  origin,
}: {
  next: string;
  packKey: string | null;
  /** "loja-demo" = veio do "Quero minha loja assim" da loja de demonstração. */
  origin: string | null;
}) {
  const [state, action, pending] = useActionState<LeadFormState, FormData>(
    saveLeadAction,
    {},
  );
  const [whatsapp, setWhatsapp] = useState("");
  return (
    <form action={action} className="grid gap-4">
      {/* Campo-isca para robôs (ver actions.ts): fora da tela, fora do Tab e sem preenchimento automático. */}
      <input
        type="text"
        name="site"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-px w-px opacity-0"
      />
      <FormError message={state.form ?? null} />
      <input type="hidden" name="voltar" value={next} />
      {packKey ? <input type="hidden" name="pacote" value={packKey} /> : null}
      {origin ? <input type="hidden" name="origem" value={origin} /> : null}
      <TextField
        label="Seu e-mail"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="voce@exemplo.com"
        required
        error={state.email}
      />
      <WhatsappField
        label="Seu WhatsApp"
        name="whatsapp"
        value={whatsapp}
        onValueChange={setWhatsapp}
        required
        error={state.whatsapp}
      />
      <Button
        type="submit"
        className="mt-1 h-12 rounded-xl text-base font-semibold"
        disabled={pending}
      >
        {pending ? "Um instante..." : "Continuar"}
        {pending ? null : <ArrowRightIcon />}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Usamos seu contato para te ajudar a terminar a loja e para enviar
        novidades e ofertas da Capricha. Você pode pedir para sair quando
        quiser. Veja a{" "}
        <Link href="/privacidade" className="underline underline-offset-2">
          Política de Privacidade
        </Link>
        .
      </p>
    </form>
  );
}
