import { Loader2 } from "lucide-react";

/** Carregamento de página: discreto, sem pular o layout. */
export function PageLoading() {
  return (
    <div
      className="flex flex-1 items-center justify-center py-24 text-muted-foreground"
      role="status"
      // O tutorial do painel espera a tela carregar antes de procurar o que destacar.
      data-page-loading
    >
      <Loader2 className="size-6 animate-spin" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
