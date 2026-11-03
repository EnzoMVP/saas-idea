"use client";

import { cn } from "cn";
import { CloudOff } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { StatusPage } from "@/components/status/status-page";
import { buttonVariants } from "@/components/ui/button";

/** Erro inesperado em qualquer tela (fora do layout raiz). */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatusPage
      icon={CloudOff}
      title="Algo deu errado"
      actions={
        <>
          <button
            type="button"
            onClick={() => retry()}
            className={cn(buttonVariants(), "h-12 rounded-xl text-[15px]")}
          >
            Tentar de novo
          </button>
          <Link
            href="/"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-12 rounded-xl text-[15px]",
            )}
          >
            Ir para o início
          </Link>
        </>
      }
    >
      Não conseguimos carregar esta tela agora. Tente de novo em alguns
      segundos.
    </StatusPage>
  );
}
