"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cancelPlanAction } from "@/app/painel/creditos/auto-renew-actions";
import { Button } from "@/components/ui/button";

/** "Cancelar plano" no aviso da mensalidade: cancela o plano e a cobrança agendada (§5.5). Pede confirmação. */
export function AutoRenewDisableButton() {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  return (
    <Button
      type="button"
      size="lg"
      variant={confirming ? "destructive" : "outline"}
      className="h-11 bg-white/70 dark:bg-transparent"
      disabled={pending}
      onBlur={() => setConfirming(false)}
      onClick={() => {
        if (!confirming) return setConfirming(true);
        start(async () => {
          const res = await cancelPlanAction();
          if (res.ok) toast.success(res.message);
          else toast.error(res.message);
        });
      }}
    >
      {pending
        ? "Cancelando…"
        : confirming
          ? "Confirmar cancelamento"
          : "Cancelar plano"}
    </Button>
  );
}
