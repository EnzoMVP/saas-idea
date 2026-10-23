"use client";
// Aviso para quem abriu o login dentro do Instagram/Facebook (pesquisa técnica §17).
import { cn } from "cn";
import { CopyIcon, ExternalLinkIcon, MoreHorizontalIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  androidChromeIntent,
  IN_APP_LABELS,
  type InAppBrowser,
} from "@/lib/auth/in-app-browser";

export function InAppBanner({
  app,
  android,
}: {
  app: InAppBrowser;
  android: boolean;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(window.location.href), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado! Cole no navegador.");
    } catch {
      toast.error("Não deu para copiar. Segure o dedo no endereço e copie.");
    }
  }

  return (
    <div className="mb-5 rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-semibold">
        Você está no navegador do {IN_APP_LABELS[app]}
      </p>
      <p className="mt-1 text-amber-900/90">
        Aqui o login com Google não funciona e o painel não pode ser
        instalado. Abra esta página no seu navegador para a melhor experiência.
      </p>
      {android ? (
        <a
          href={url ? androidChromeIntent(url) : undefined}
          className={cn(
            buttonVariants(),
            "mt-3 h-11 w-full rounded-xl text-base",
          )}
        >
          <ExternalLinkIcon />
          Abrir no navegador
        </a>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-amber-900/90">
          Toque em
          <span className="inline-flex size-6 items-center justify-center rounded-md bg-amber-200/70">
            <MoreHorizontalIcon className="size-4" />
          </span>
          e depois em <strong>Abrir no navegador</strong>.
        </p>
      )}
      <Button
        variant="outline"
        className="mt-2 h-11 w-full rounded-xl border-amber-300 bg-white/70 text-base"
        onClick={copy}
      >
        <CopyIcon />
        Copiar link
      </Button>
    </div>
  );
}
