"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * "Aguardando pagamento" (§5.4.1): atualiza a tela sozinha até o Mercado Pago confirmar.
 * A cada 4 s nos primeiros 2 min (cartão e Pix rápido), depois a cada 15 s (Pix pago mais tarde).
 */
export function PaymentRefresh() {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
      timer = setTimeout(tick, Date.now() - started < 120_000 ? 4000 : 15_000);
    };
    timer = setTimeout(tick, 4000);
    return () => clearTimeout(timer);
  }, [router]);
  return null;
}
