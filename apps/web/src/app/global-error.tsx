"use client";

import "./globals.css";

/** Erro no layout raiz: precisa trazer o próprio <html>/<body>. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center font-sans text-foreground">
        <h1 className="text-xl font-semibold">Algo deu errado</h1>
        <p className="max-w-sm text-[15px] text-muted-foreground">
          Não conseguimos abrir o site agora. Tente de novo em alguns segundos.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="h-12 rounded-xl bg-primary px-6 text-[15px] font-medium text-primary-foreground"
        >
          Tentar de novo
        </button>
      </body>
    </html>
  );
}
