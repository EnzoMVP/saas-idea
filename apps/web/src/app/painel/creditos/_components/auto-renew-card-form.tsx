"use client";

// Cartão do plano mensal (§5.5): cadastrar/trocar o cartão ou assinar o plano (primeira compra). Número,
// validade e CVV são digitados nos campos seguros do Mercado Pago (iframes do MercadoPago.js, pesquisa
// técnica §14.1): o nosso servidor só recebe o token de uso único, a bandeira e os 4 últimos dígitos.
// Sem Mercado Pago configurado (desenvolvimento), oferece um cartão de teste simulado.
import { FlaskConical, Lock } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type AutoRenewActionResult,
  type CardInput,
  saveAutoRenewCardAction,
} from "../auto-renew-actions";

interface CardFormProps {
  /** O que fazer com o cartão (padrão: salvar como cartão do plano). */
  onSubmitCard?: (card: CardInput) => Promise<AutoRenewActionResult>;
  /** Texto do botão (padrão "Salvar cartão"). */
  submitLabel?: string;
  /** Linha sob os campos (padrão: "Nada é cobrado agora"). */
  note?: string;
  /** Mostra o toast de sucesso (desligue quando a tela muda sozinha depois). */
  toastOnSuccess?: boolean;
  disabled?: boolean;
  onDone: () => void;
  onCancel?: () => void;
}

const SDK_URL = "https://sdk.mercadopago.com/js/v2";

interface MpField {
  mount(containerId: string): MpField;
  unmount(): void;
  on(event: "binChange", cb: (data: { bin?: string | null }) => void): void;
}

interface MpInstance {
  fields: {
    create(
      type: "cardNumber" | "expirationDate" | "securityCode",
      opts?: { placeholder?: string; style?: Record<string, string> },
    ): MpField;
    createCardToken(input: {
      cardholderName: string;
      identificationType: string;
      identificationNumber: string;
    }): Promise<{ id: string; last_four_digits?: string }>;
  };
  getPaymentMethods(input: {
    bin: string;
  }): Promise<{ results: { id: string; payment_type_id: string }[] }>;
}

declare global {
  interface Window {
    MercadoPago?: new (
      publicKey: string,
      opts?: { locale?: string },
    ) => MpInstance;
  }
}

let sdkPromise: Promise<void> | null = null;
function loadSdk(): Promise<void> {
  if (window.MercadoPago) return Promise.resolve();
  sdkPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error("Falha ao carregar o Mercado Pago"));
    };
    document.head.append(script);
  });
  return sdkPromise;
}

export function AutoRenewCardForm({
  entry,
  ...props
}: CardFormProps & { entry: { publicKey: string } | { simulated: true } }) {
  return "simulated" in entry ? (
    <SimulatedCard {...props} />
  ) : (
    <SecureFieldsCard publicKey={entry.publicKey} {...props} />
  );
}

function useSubmitCard({
  onSubmitCard = saveAutoRenewCardAction,
  toastOnSuccess = true,
  onDone,
}: CardFormProps) {
  return async (card: CardInput) => {
    const res = await onSubmitCard(card);
    if (res.ok) {
      if (toastOnSuccess) toast.success(res.message);
      onDone();
    } else toast.error(res.message);
  };
}

function SimulatedCard(props: CardFormProps) {
  const { onCancel, submitLabel, disabled } = props;
  const submitCard = useSubmitCard(props);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed border-violet-300 bg-violet-50 p-3 text-violet-950 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-100">
      <p className="flex items-start gap-2 text-sm">
        <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          <strong>Modo de desenvolvimento:</strong> Mercado Pago não
          configurado. Use um cartão de teste simulado (as cobranças são
          aprovadas na hora).
        </span>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          size="lg"
          className="h-auto min-h-11 whitespace-normal py-2"
          disabled={pending || disabled}
          onClick={() =>
            start(() =>
              submitCard({
                token: `simulado-${crypto.randomUUID()}`,
                paymentMethodId: "visa",
                paymentTypeId: "credit_card",
                last4: "4242",
              }),
            )
          }
        >
          {pending
            ? "Enviando…"
            : submitLabel
              ? `${submitLabel} (cartão de teste •••• 4242)`
              : "Usar cartão de teste •••• 4242"}
        </Button>
        {onCancel && (
          <Button
            type="button"
            size="lg"
            variant="ghost"
            className="h-auto min-h-11 whitespace-normal py-2"
            onClick={onCancel}
          >
            Cancelar
          </Button>
        )}
      </div>
    </div>
  );
}

function SecureFieldsCard({
  publicKey,
  ...props
}: CardFormProps & { publicKey: string }) {
  const { onCancel, submitLabel, note, disabled } = props;
  const submitCard = useSubmitCard(props);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ids = {
    number: `mp-number-${uid}`,
    expiry: `mp-expiry-${uid}`,
    cvv: `mp-cvv-${uid}`,
  };
  const mpRef = useRef<MpInstance | null>(null);
  const methodRef = useRef<{ id: string; type: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    const mounted: MpField[] = [];
    loadSdk()
      .then(() => {
        if (cancelled || !window.MercadoPago) return;
        const mp = new window.MercadoPago(publicKey, { locale: "pt-BR" });
        mpRef.current = mp;
        const style = { fontSize: "16px" };
        const number = mp.fields
          .create("cardNumber", { placeholder: "0000 0000 0000 0000", style })
          .mount(ids.number);
        mounted.push(
          number,
          mp.fields
            .create("expirationDate", { placeholder: "MM/AA", style })
            .mount(ids.expiry),
          mp.fields
            .create("securityCode", { placeholder: "CVV", style })
            .mount(ids.cvv),
        );
        number.on("binChange", async ({ bin }) => {
          if (!bin) {
            methodRef.current = null;
            return;
          }
          try {
            const { results } = await mp.getPaymentMethods({ bin });
            const m = results[0];
            methodRef.current = m
              ? { id: m.id, type: m.payment_type_id }
              : null;
          } catch {
            methodRef.current = null;
          }
        });
        setReady(true);
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
      for (const f of mounted) f.unmount();
    };
  }, [publicKey, ids.number, ids.expiry, ids.cvv]);

  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const name = String(data.get("cardholderName") ?? "").trim();
    const cpf = String(data.get("cpf") ?? "").replace(/\D/g, "");
    if (!name || cpf.length !== 11) {
      toast.error("Preencha o nome impresso no cartão e o CPF do titular.");
      return;
    }
    start(async () => {
      const mp = mpRef.current;
      const method = methodRef.current;
      if (!mp || !method) {
        toast.error("Confira o número do cartão.");
        return;
      }
      let token: { id: string; last_four_digits?: string };
      try {
        token = await mp.fields.createCardToken({
          cardholderName: name,
          identificationType: "CPF",
          identificationNumber: cpf,
        });
      } catch {
        toast.error("Confira os dados do cartão.");
        return;
      }
      await submitCard({
        token: token.id,
        paymentMethodId: method.id,
        paymentTypeId: method.type as "credit_card",
        last4: token.last_four_digits ?? "",
      });
    });
  }

  if (loadError)
    return (
      <p className="text-sm text-destructive">
        Não conseguimos abrir o cadastro do cartão. Recarregue a página e tente
        de novo.
      </p>
    );

  const field =
    "h-11 rounded-lg border border-input bg-background px-3 py-2 [&_iframe]:h-6 [&_iframe]:w-full";
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.number}>Número do cartão</Label>
        <div id={ids.number} className={field} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.expiry}>Validade</Label>
          <div id={ids.expiry} className={field} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.cvv}>CVV</Label>
          <div id={ids.cvv} className={field} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`name-${uid}`}>Nome impresso no cartão</Label>
        <Input
          id={`name-${uid}`}
          name="cardholderName"
          autoComplete="cc-name"
          className="h-11 text-base"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`cpf-${uid}`}>CPF do titular</Label>
        <Input
          id={`cpf-${uid}`}
          name="cpf"
          inputMode="numeric"
          autoComplete="off"
          placeholder="000.000.000-00"
          className="h-11 text-base"
          required
        />
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="size-3.5 shrink-0" aria-hidden />
        {note ?? "Dados protegidos pelo Mercado Pago. Nada é cobrado agora."}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="submit"
          size="lg"
          className="h-auto min-h-11 whitespace-normal py-2"
          disabled={!ready || pending || disabled}
        >
          {pending ? "Enviando…" : (submitLabel ?? "Salvar cartão")}
        </Button>
        {onCancel && (
          <Button
            type="button"
            size="lg"
            variant="ghost"
            className="h-auto min-h-11 whitespace-normal py-2"
            onClick={onCancel}
          >
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}
