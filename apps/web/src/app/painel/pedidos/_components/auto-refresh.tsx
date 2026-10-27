"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Atualiza a página enquanto algo é gerado no worker (PDF, miniaturas). Para depois de ~2 min. */
export function AutoRefresh({
  active,
  everyMs = 4000,
}: {
  active: boolean;
  everyMs?: number;
}) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let n = 0;
    const id = setInterval(() => {
      n++;
      router.refresh();
      if (n * everyMs > 120_000) clearInterval(id);
    }, everyMs);
    return () => clearInterval(id);
  }, [active, everyMs, router]);
  return null;
}
