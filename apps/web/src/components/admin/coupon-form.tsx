"use client";
// Cadastro de cupom de criadora no admin (§5.4.2).
import { PlusCircle } from "lucide-react";
import { useActionState, useEffect, useId, useRef } from "react";
import { createCouponAction } from "@/app/admin/cupons/actions";
import type { AdminFormState } from "@/app/admin/lojas/[id]/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const INITIAL: AdminFormState = { status: "idle" };

export function CouponForm() {
  const [state, action, pending] = useActionState(createCouponAction, INITIAL);
  const form = useRef<HTMLFormElement>(null);
  const codeId = useId();
  const nameId = useId();
  // Sucesso: limpa o formulário para o próximo cupom.
  useEffect(() => {
    if (state.nonce) form.current?.reset();
  }, [state.nonce]);
  return (
    <form
      ref={form}
      action={action}
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={codeId} className="text-sm font-medium">
          Cupom
        </label>
        <Input
          id={codeId}
          name="code"
          required
          maxLength={24}
          placeholder="MARI10"
          autoComplete="off"
          autoCapitalize="characters"
          className="h-10 font-semibold tracking-wide uppercase"
          aria-invalid={state.errors?.code ? true : undefined}
        />
        {state.errors?.code ? (
          <p className="text-sm text-destructive">{state.errors.code}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-sm font-medium">
          Criadora
        </label>
        <Input
          id={nameId}
          name="creatorName"
          required
          maxLength={80}
          placeholder="Mariana (@marianapapel)"
          className="h-10"
          aria-invalid={state.errors?.creatorName ? true : undefined}
        />
        {state.errors?.creatorName ? (
          <p className="text-sm text-destructive">{state.errors.creatorName}</p>
        ) : null}
      </div>
      <Button type="submit" className="h-10 sm:mt-[26px]" disabled={pending}>
        <PlusCircle />
        Criar cupom
      </Button>
      <p
        role="status"
        aria-live="polite"
        className={cn(
          "text-sm sm:col-span-3",
          state.status === "success" && "text-emerald-700",
          state.status === "error" && "text-destructive",
        )}
      >
        {state.message ?? ""}
      </p>
    </form>
  );
}
