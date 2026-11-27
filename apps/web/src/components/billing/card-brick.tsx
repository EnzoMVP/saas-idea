"use client";

// Cartão da assinatura (§5.5): o formulário é o Card Payment Brick do Mercado Pago, dentro do Capricha
// (sem redirecionar). O nosso servidor só recebe o token de uso único, a bandeira e os 4 últimos dígitos;
// número, validade e CVV ficam no Mercado Pago. Só cartão de crédito, à vista.
// Sem Mercado Pago configurado (desenvolvimento), oferece um cartão de teste simulado.
import { FlaskConical, Lock } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export type CardEntry = { publicKey: string } | { simulated: true };

/** Cartão vindo do Brick (o token vale uma vez só e nunca é guardado). */
export interface BrickCard {
  token: string;
  paymentMethodId: string;
  issuerId: string | null;
  last4: string | null;
}

export interface CardActionResult {
  ok: boolean;
  message: string;
}

export interface CardBrickProps {
  entry: CardEntry;
  /** Valor exibido/validado pelo Brick (centavos). */
  amountCents: number;
  email?: string | null;
  submitLabel: string;
  /** Linha sob o formulário. */
  note?: string;
  onCard: (card: BrickCard) => Promise<CardActionResult>;
  /** Depois de um resultado ok (padrão: toast de sucesso). */
  onDone?: (res: CardActionResult) => void;
  onCancel?: () => void;
  /** Mostra o toast de sucesso (desligue quando a tela muda sozinha depois). */
  toastOnSuccess?: boolean;
  disabled?: boolean;
}

/** Token do cartão de teste que simula recusa (igual a SIMULATED_REFUSED_TOKEN no servidor). */
const SIMULATED_REFUSED_TOKEN = "simulado-recusado";

export function CardBrick(props: CardBrickProps) {
  return "simulated" in props.entry ? (
    <SimulatedCard {...props} />
  ) : (
    <MercadoPagoCard publicKey={props.entry.publicKey} {...props} />
  );
}

function useSend({ onCard, onDone, toastOnSuccess = true }: CardBrickProps) {
  return async (card: BrickCard) => {
    const res = await onCard(card);
    if (res.ok) {
      if (toastOnSuccess) toast.success(res.message);
      onDone?.(res);
    } else toast.error(res.message);
  };
}

function CancelButton({ onCancel }: { onCancel?: () => void }) {
  if (!onCancel) return null;
  return (
    <Button
      type="button"
      size="lg"
      variant="ghost"
      className="h-auto min-h-11 whitespace-normal py-2"
      onClick={onCancel}
    >
      Cancelar
    </Button>
  );
}

function SimulatedCard(props: CardBrickProps) {
  const { submitLabel, disabled, onCancel } = props;
  const send = useSend(props);
  const [pending, start] = useTransition();
  const card = (token: string): BrickCard => ({
    token,
    paymentMethodId: "visa",
    issuerId: null,
    last4: "4242",
  });
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-dashed border-violet-300 bg-violet-50 p-3 text-violet-950 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-100">
      <p className="flex items-start gap-2 text-sm">
        <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          <strong>Modo de desenvolvimento:</strong> Mercado Pago não
          configurado. Use um cartão de teste simulado (as cobranças são
          aprovadas na hora).
        </span>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          size="lg"
          className="h-auto min-h-11 whitespace-normal py-2"
          disabled={pending || disabled}
          onClick={() =>
            start(() => send(card(`simulado-${crypto.randomUUID()}`)))
          }
        >
          {pending ? "Enviando…" : `${submitLabel} (cartão de teste •••• 4242)`}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="h-auto min-h-11 whitespace-normal py-2"
          disabled={pending || disabled}
          onClick={() => start(() => send(card(SIMULATED_REFUSED_TOKEN)))}
        >
          Simular cartão recusado
        </Button>
        <CancelButton onCancel={onCancel} />
      </div>
    </div>
  );
}

const SDK_URL = "https://sdk.mercadopago.com/js/v2";

interface BrickFormData {
  token?: string;
  payment_method_id?: string;
  issuer_id?: string | number | null;
}

interface BrickController {
  getFormData(): Promise<BrickFormData | null | undefined>;
  getAdditionalData?(): Promise<{ lastFourDigits?: string } | null | undefined>;
  unmount(): void;
}

interface MpInstance {
  bricks(): {
    create(
      kind: "cardPayment",
      containerId: string,
      settings: Record<string, unknown>,
    ): Promise<BrickController>;
  };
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

function MercadoPagoCard({
  publicKey,
  ...props
}: CardBrickProps & { publicKey: string }) {
  const { amountCents, email, submitLabel, note, disabled, onCancel } = props;
  const send = useSend(props);
  const containerId = `mp-card-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const controllerRef = useRef<BrickController | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // Campos do cartão sem carregar (rede do celular oscilou): oferece montar o formulário de novo.
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setSlow(false);
    const slowTimer = setTimeout(() => !cancelled && setSlow(true), 15_000);
    // Nova tentativa: o container é reaproveitado, então limpa o que sobrou do Brick anterior.
    if (attempt > 0) document.getElementById(containerId)?.replaceChildren();
    loadSdk()
      .then(async () => {
        if (cancelled || !window.MercadoPago) return;
        const mp = new window.MercadoPago(publicKey, { locale: "pt-BR" });
        const controller = await mp
          .bricks()
          .create("cardPayment", containerId, {
            initialization: {
              amount: amountCents / 100,
              ...(email ? { payer: { email } } : {}),
            },
            customization: {
              visual: { hidePaymentButton: true },
              paymentMethods: {
                minInstallments: 1,
                maxInstallments: 1,
                types: { excluded: ["debit_card", "prepaid_card"] },
              },
            },
            callbacks: {
              onReady: () => !cancelled && setReady(true),
              // O envio é pelo nosso botão (getFormData), não pelo do Brick.
              onSubmit: () => Promise.resolve(),
              onError: (err: unknown) => console.error("[mercadopago]", err),
            },
          });
        if (cancelled) controller.unmount();
        else controllerRef.current = controller;
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      controllerRef.current?.unmount();
      controllerRef.current = null;
    };
  }, [publicKey, containerId, amountCents, email, attempt]);

  function submit() {
    start(async () => {
      const controller = controllerRef.current;
      if (!controller) return;
      let data: BrickFormData | null | undefined;
      try {
        data = await controller.getFormData();
      } catch {
        data = null;
      }
      if (!data?.token || !data.payment_method_id) {
        toast.error("Confira os dados do cartão.");
        return;
      }
      const extra = await controller.getAdditionalData?.().catch(() => null);
      await send({
        token: data.token,
        paymentMethodId: data.payment_method_id,
        issuerId:
          data.issuer_id === undefined || data.issuer_id === null
            ? null
            : String(data.issuer_id),
        last4: extra?.lastFourDigits ?? null,
      });
    });
  }

  if (loadError)
    return (
      <p className="text-sm text-destructive">
        Não conseguimos abrir o formulário do cartão. Recarregue a página e
        tente de novo.
      </p>
    );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div id={containerId} className="min-h-40 min-w-0" />
      {slow && !ready ? (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm">
          <p>Os campos do cartão estão demorando para carregar.</p>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Carregar de novo
          </Button>
        </div>
      ) : null}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="size-3.5 shrink-0" aria-hidden />
        {note ?? "Dados do cartão protegidos pelo Mercado Pago."}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          size="lg"
          className="h-auto min-h-11 whitespace-normal py-2"
          disabled={!ready || pending || disabled}
          onClick={submit}
        >
          {pending ? "Enviando…" : submitLabel}
        </Button>
        <CancelButton onCancel={onCancel} />
      </div>
    </div>
  );
}
