"use client";

import { MinusCircle, PlusCircle } from "lucide-react";
import { useActionState, useId } from "react";
import type { AdminFormState } from "@/app/admin/lojas/[id]/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Action = (prev: AdminFormState, form: FormData) => Promise<AdminFormState>;

const INITIAL: AdminFormState = { status: "idle" };

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

function FormMessage({ state }: { state: AdminFormState }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "min-h-5 text-sm",
        state.status === "success" && "text-emerald-700",
        state.status === "error" && "text-destructive",
      )}
    >
      {state.message ?? ""}
    </p>
  );
}

function ReasonField({
  label,
  placeholder,
  error,
}: {
  label: string;
  placeholder: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label} <span className="text-destructive">*</span>
      </label>
      <Textarea
        id={id}
        name="reason"
        required
        minLength={5}
        maxLength={500}
        rows={2}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function AdjustCreditsForm({
  action,
  available,
}: {
  action: Action;
  available: number;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const amountId = useId();
  return (
    <form
      key={state.nonce}
      action={formAction}
      className="flex flex-col gap-4"
      aria-label="Ajuste manual de créditos"
    >
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Tipo de ajuste</legend>
        {(
          [
            { value: "add", label: "Adicionar", icon: PlusCircle },
            { value: "remove", label: "Remover", icon: MinusCircle },
          ] as const
        ).map((opt) => (
          <label
            key={opt.value}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-input px-3 py-2.5 text-sm font-medium has-checked:border-primary has-checked:bg-primary/5 has-checked:text-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="direction"
              value={opt.value}
              defaultChecked={opt.value === "add"}
              className="sr-only"
            />
            <opt.icon className="size-4" aria-hidden="true" />
            {opt.label}
          </label>
        ))}
      </fieldset>
      <FieldError id="direction-error" message={state.errors?.direction} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={amountId} className="text-sm font-medium">
          Quantidade de créditos <span className="text-destructive">*</span>
        </label>
        <Input
          id={amountId}
          name="amount"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          required
          className="h-10 w-40"
          aria-invalid={state.errors?.amount ? true : undefined}
          aria-describedby={`${amountId}-hint`}
        />
        <p id={`${amountId}-hint`} className="text-xs text-muted-foreground">
          Disponível agora: {available}. Créditos reservados não podem ser
          removidos.
        </p>
        <FieldError id={`${amountId}-error`} message={state.errors?.amount} />
      </div>
      <ReasonField
        label="Motivo (fica no extrato)"
        placeholder="Ex.: cortesia de boas-vindas, estorno no Mercado Pago…"
        error={state.errors?.reason}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Salvando…" : "Registrar ajuste"}
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function StoreStatusForm({
  action,
  currentStatus,
}: {
  action: Action;
  currentStatus: "active" | "suspended";
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const suspending = currentStatus === "active";
  return (
    <form
      key={state.nonce}
      action={formAction}
      className="flex flex-col gap-4"
      aria-label={suspending ? "Suspender loja" : "Reativar loja"}
    >
      <input
        type="hidden"
        name="status"
        value={suspending ? "suspended" : "active"}
      />
      <p className="text-sm text-muted-foreground">
        {suspending
          ? "A loja sai do ar para as clientes. Nada é apagado e dá para reativar depois."
          : "A loja volta a aceitar pedidos imediatamente."}
      </p>
      <ReasonField
        label={suspending ? "Motivo da suspensão" : "Motivo da reativação"}
        placeholder={
          suspending
            ? "Ex.: denúncia de conteúdo sem licença"
            : "Ex.: pendência resolvida com a vendedora"
        }
        error={state.errors?.reason}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          size="lg"
          variant={suspending ? "destructive" : "default"}
          disabled={pending}
        >
          {pending
            ? "Salvando…"
            : suspending
              ? "Suspender loja"
              : "Reativar loja"}
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
