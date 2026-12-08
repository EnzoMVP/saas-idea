"use client";
// Copiar o link do convite ou abrir o WhatsApp com a mensagem pronta (§5.4.4).
import { CheckIcon, CopyIcon, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

export function inviteMessage(link: string): string {
  return `Oi! Separei um mês grátis da Capricha pra você montar sua loja de papelaria personalizada: a cliente monta a capa e você recebe o PDF pronto pra imprimir. Sem cartão. É só entrar por aqui: ${link}`;
}

export function InviteLinkActions({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-10"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            window.prompt("Copie o link:", link);
          }
        }}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? "Copiado" : "Copiar link"}
      </Button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(inviteMessage(link))}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "outline", className: "h-10" })}
      >
        <MessageCircle />
        Mandar no WhatsApp
      </a>
    </div>
  );
}
