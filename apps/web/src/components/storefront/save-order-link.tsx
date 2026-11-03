"use client";
// "Salvar link" do pedido: copiar ou mandar para si no WhatsApp, para não perder o acompanhamento
// em outro aparelho/navegador (ex.: abriu a loja pelo Instagram). Spec §4.7.
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { APP_URL } from "@/lib/brand";
import {
  saveLinkMessage,
  whatsappToSelfLink,
} from "@/lib/storefront/my-orders";
import { cn } from "@/lib/utils";
import { WhatsappIcon } from "./whatsapp-button";

export function trackingUrlFor(token: string): string {
  return `${APP_URL}/pedido/${token}`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Navegadores internos sem Clipboard API: textarea + execCommand.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Dois botões lado a lado: "Copiar link" e "Enviar a mim" (WhatsApp). */
export function SaveOrderLink({
  token,
  orderNumber,
  storeName,
  size = "md",
  className,
}: {
  token: string;
  orderNumber: number;
  storeName: string;
  size?: "md" | "sm";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const url = trackingUrlFor(token);
  const wa = whatsappToSelfLink(
    saveLinkMessage({ storeName, orderNumber, trackingUrl: url }),
  );
  const btn = cn(
    "inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-background font-medium ring-1 ring-foreground/10 transition hover:bg-muted active:scale-[0.98]",
    size === "md" ? "h-11 px-4 text-sm" : "h-10 px-3 text-[13px]",
  );
  return (
    <div className={cn("flex gap-2", className)}>
      <button
        type="button"
        className={btn}
        aria-label={`Copiar link do pedido #${orderNumber}`}
        onClick={async () => {
          if (await copyText(url)) {
            setCopied(true);
            toast.success("Link copiado. Guarde onde você não perca.");
            setTimeout(() => setCopied(false), 2500);
          } else {
            toast.error("Não deu para copiar. Use “Enviar a mim”.");
          }
        }}
      >
        {copied ? (
          <Check className="size-4 shrink-0 text-emerald-600" />
        ) : (
          <Copy className="size-4 shrink-0" />
        )}
        <span className="truncate">{copied ? "Copiado" : "Copiar link"}</span>
      </button>
      <a
        href={wa}
        target="_blank"
        rel="noopener noreferrer"
        className={btn}
        aria-label={`Enviar o link do pedido #${orderNumber} para mim no WhatsApp`}
      >
        <WhatsappIcon className="size-4 shrink-0 text-[#25d366]" />
        <span className="truncate">Enviar a mim</span>
      </a>
    </div>
  );
}
