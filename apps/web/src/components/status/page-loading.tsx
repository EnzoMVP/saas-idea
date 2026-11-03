import { Loader2 } from "lucide-react";

/** Carregamento de página: discreto, sem pular o layout. */
export function PageLoading() {
  return (
    <div
      className="flex flex-1 items-center justify-center py-24 text-muted-foreground"
      role="status"
    >
      <Loader2 className="size-6 animate-spin" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
