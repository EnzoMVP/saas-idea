"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { setAutoRenewEnabledAction } from "@/app/painel/creditos/auto-renew-actions";
import { Button } from "@/components/ui/button";

/** "Não renovar": desliga a renovação e cancela a cobrança agendada (§5.5). */
export function AutoRenewDisableButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="lg"
      variant="outline"
      className="h-11 bg-white/70 dark:bg-transparent"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await setAutoRenewEnabledAction(false);
          if (res.ok) toast.success(res.message);
          else toast.error(res.message);
        })
      }
    >
      {pending ? "Desativando…" : "Não renovar, desativar"}
    </Button>
  );
}
