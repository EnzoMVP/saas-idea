"use client";

import type { ToasterProps } from "sonner";
import dynamic from "next/dynamic";

// O Toaster (sonner + next-themes) só chega depois da página interativa: nenhuma tela mostra
// aviso na carga, e assim ele não pesa no JavaScript inicial de todas as rotas.
const Toaster = dynamic(() => import("./sonner").then((m) => m.Toaster), {
  ssr: false,
});

export function LazyToaster(props: ToasterProps) {
  return <Toaster {...props} />;
}
