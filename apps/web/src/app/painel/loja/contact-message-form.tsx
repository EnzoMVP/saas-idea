"use client";
// Modelo da mensagem do "Chamar no WhatsApp" (§6.8): variáveis para tocar, prévia ao vivo e volta ao padrão.
import { PlusIcon, RotateCcwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/panel/form";
import { Button } from "@/components/ui/button";
import {
  buildCustomerContactMessage,
  CUSTOMER_CONTACT_TEMPLATE_MAX,
  CUSTOMER_CONTACT_VARIABLES,
  DEFAULT_CUSTOMER_CONTACT_TEMPLATE,
  effectiveCustomerContactTemplate,
} from "@/lib/whatsapp";
import { updateCustomerContactTemplate } from "./actions";

export function ContactMessageForm({
  template: saved,
  storeName,
  exampleTrackingUrl,
}: {
  template: string | null;
  storeName: string;
  exampleTrackingUrl: string;
}) {
  const router = useRouter();
  const initial = effectiveCustomerContactTemplate(saved);
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const isDefault =
    effectiveCustomerContactTemplate(text) ===
    DEFAULT_CUSTOMER_CONTACT_TEMPLATE;
  const dirty = effectiveCustomerContactTemplate(text) !== initial;
  const preview = buildCustomerContactMessage(text, {
    customerName: "Maria Souza",
    storeName,
    orderNumber: 128,
    trackingUrl: exampleTrackingUrl,
  });

  /** Põe a variável onde está o cursor (ou no fim), com espaço antes se preciso. */
  function insert(key: string) {
    const el = ref.current;
    const token = `{${key}}`;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const before = text.slice(0, start);
    const pad =
      before && !/\s$/.test(before) && !/[#(]$/.test(before) ? " " : "";
    const next = `${before}${pad}${token}${text.slice(end)}`;
    if (next.length > CUSTOMER_CONTACT_TEMPLATE_MAX) return;
    setText(next);
    const caret = start + pad.length + token.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const result = await updateCustomerContactTemplate(text);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success("Mensagem salva!");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <FormError message={error} />
      <div className="grid gap-2">
        <label htmlFor="contact-template" className="text-sm font-medium">
          Sua mensagem
        </label>
        <textarea
          id="contact-template"
          ref={ref}
          value={text}
          maxLength={CUSTOMER_CONTACT_TEMPLATE_MAX}
          rows={4}
          onChange={(e) => setText(e.target.value)}
          className="min-h-28 w-full rounded-xl border border-input bg-card px-3 py-2.5 text-base leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <div className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
          <span>Deixe em branco para usar a mensagem padrão.</span>
          <span className="shrink-0 tabular-nums">
            {text.length}/{CUSTOMER_CONTACT_TEMPLATE_MAX}
          </span>
        </div>
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Toque para incluir</p>
        <div className="flex flex-wrap gap-2">
          {CUSTOMER_CONTACT_VARIABLES.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => insert(v.key)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-3 text-sm font-medium text-primary transition hover:bg-primary/10"
              aria-label={`Incluir ${v.label}`}
            >
              <PlusIcon className="size-4" />
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Prévia</p>
        <div className="rounded-2xl bg-[#e9e2d7] p-3">
          <p className="ml-auto w-fit max-w-[92%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap text-[#111b21] shadow-sm [overflow-wrap:anywhere]">
            {preview}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Exemplo com a cliente “Maria Souza” e o pedido #128. Entra só o
          primeiro nome; se a cliente não tiver nome, ele sai da frase.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          className="h-11 flex-1 rounded-xl text-base font-semibold sm:flex-none sm:px-6"
          disabled={pending || !dirty}
        >
          {pending ? "Salvando..." : "Salvar mensagem"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 flex-1 rounded-xl sm:flex-none sm:px-4"
          disabled={isDefault}
          onClick={() => setText(DEFAULT_CUSTOMER_CONTACT_TEMPLATE)}
        >
          <RotateCcwIcon />
          Usar a padrão
        </Button>
      </div>
    </form>
  );
}
