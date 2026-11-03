"use client";
// "Já vi" do aviso de pedidos novos: marca como vistos os pedidos até o momento em que o Início foi montado.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { markOrdersSeenAction } from "@/app/painel/pedidos/actions";
import { Button } from "@/components/ui/button";

export function DismissNewOrders({ renderedAt }: { renderedAt: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      className="h-11 flex-1 rounded-xl sm:flex-none sm:px-4"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await markOrdersSeenAction(renderedAt);
          router.refresh();
        })
      }
    >
      {pending ? "Um instante..." : "Já vi, dispensar"}
    </Button>
  );
}
