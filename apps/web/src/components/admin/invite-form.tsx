"use client";
// Novo convite de mês grátis no admin (§5.4.4): nome de quem vai receber → link pronto para copiar ou mandar.
import { PlusCircle } from "lucide-react";
import { useActionState, useEffect, useId, useRef } from "react";
import {
  createInviteAction,
  type InviteFormState,
} from "@/app/admin/convites/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InviteLinkActions } from "./invite-link-actions";

const INITIAL: InviteFormState = { status: "idle" };

export function InviteForm() {
  const [state, action, pending] = useActionState(createInviteAction, INITIAL);
  const form = useRef<HTMLFormElement>(null);
  const nameId = useId();
  useEffect(() => {
    if (state.nonce) form.current?.reset();
  }, [state.nonce]);
  return (
    <div className="grid gap-4">
      <form
        ref={form}
        action={action}
        className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={nameId} className="text-sm font-medium">
            Para quem é
          </label>
          <Input
            id={nameId}
            name="name"
            required
            maxLength={80}
            placeholder="Mari, ateliê de BH"
            autoComplete="off"
            className="h-11"
            aria-invalid={state.error ? true : undefined}
          />
          {state.error ? (
            <p className="text-sm text-destructive">{state.error}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Só você vê esse nome. Ele serve para acompanhar quem usou.
            </p>
          )}
        </div>
        <Button type="submit" className="h-11 sm:mt-[26px]" disabled={pending}>
          <PlusCircle />
          Criar convite
        </Button>
      </form>
      <div role="status" aria-live="polite">
        {state.status === "success" && state.link ? (
          <div className="grid gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100">
            <p>{state.message}</p>
            <p className="font-mono text-xs break-all">{state.link}</p>
            <InviteLinkActions link={state.link} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
