"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/panel/action-result";

/** Roda uma Server Action do painel: mostra o erro em toast e atualiza a tela no sucesso. */
export function useRun() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function run<T extends object>(
    action: () => Promise<ActionResult<T>>,
    success?: string,
  ): Promise<(ActionResult<T> & { ok: true }) | null> {
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return null;
      }
      if (success) toast.success(success);
      router.refresh();
      return result;
    } catch (err) {
      console.error(err);
      toast.error("Algo deu errado. Tente de novo.");
      return null;
    } finally {
      setPending(false);
    }
  }
  return { run, pending };
}
