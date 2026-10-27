"use client";

import { FlaskConical } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { simulatePaymentAction } from "../actions";

/** Só desenvolvimento: sem token do Mercado Pago, simula o webhook de pagamento aprovado. */
export function SimulatePayment({
  paymentId,
  label,
}: {
  paymentId: string;
  label: string;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed border-violet-300 bg-violet-50 p-4 text-violet-950 sm:flex-row sm:items-center dark:border-violet-800 dark:bg-violet-950 dark:text-violet-100">
      <FlaskConical className="size-5 shrink-0" aria-hidden />
      <p className="flex-1 text-sm">
        <strong>Modo de desenvolvimento:</strong> Mercado Pago não configurado.
        Simule a aprovação do pagamento de {label}.
      </p>
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await simulatePaymentAction(paymentId);
            if (res.ok) toast.success(res.message);
            else toast.error(res.message);
          })
        }
      >
        Simular pagamento aprovado
      </Button>
    </div>
  );
}
