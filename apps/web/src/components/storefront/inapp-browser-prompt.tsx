"use client";
// Modal do navegador interno do Instagram/Facebook (spec §4.1, pesquisa §17).
import { Check, Copy, ExternalLink, MoreHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  androidChromeIntentUrl,
  detectInAppBrowser,
  IN_APP_LABELS,
  type InAppBrowserInfo,
  iosSafariUrl,
} from "@/lib/inapp-browser";
import {
  inAppStayChosen,
  rememberInAppStay,
} from "@/lib/storefront/cart-store";

export function InAppBrowserPrompt() {
  const [info, setInfo] = useState<InAppBrowserInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const detected = detectInAppBrowser(navigator.userAgent);
    if (!detected.app || inAppStayChosen()) return;
    setInfo(detected);
    setOpen(true);
  }, []);

  if (!info?.app) return null;
  const appName = IN_APP_LABELS[info.app];

  function stayHere() {
    rememberInAppStay();
    setOpen(false);
  }

  function openOutside() {
    const here = window.location.href;
    if (info?.os === "android") {
      window.location.href = androidChromeIntentUrl(here);
      // se o intent não disparar, mostra o passo a passo
      setTimeout(() => setShowSteps(true), 1500);
      return;
    }
    if (info?.os === "ios") {
      window.location.href = iosSafariUrl(here);
      setTimeout(() => {
        if (document.visibilityState === "visible") setShowSteps(true);
      }, 1200);
      return;
    }
    setShowSteps(true);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      const input = document.createElement("input");
      input.value = window.location.href;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : stayHere())}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%-2rem)] gap-5 rounded-3xl p-6 sm:max-w-sm"
        data-testid="inapp-prompt"
      >
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <ExternalLink className="size-6" />
        </div>
        <div className="space-y-2 text-center">
          <DialogTitle className="text-lg font-semibold">
            Abrir no navegador?
          </DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed text-muted-foreground">
            Para a melhor experiência, vamos abrir esta loja no seu navegador.
            Deseja seguir?
          </DialogDescription>
        </div>

        {showSteps && (
          <div
            className="space-y-3 rounded-2xl bg-muted p-4 text-sm"
            data-testid="inapp-steps"
          >
            <p className="font-medium">Se não abriu sozinho:</p>
            <ol className="space-y-2.5">
              <li className="flex items-center gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-xs font-bold">
                  1
                </span>
                <span>
                  Toque em{" "}
                  <MoreHorizontal className="inline size-4 align-text-bottom" />{" "}
                  no canto{" "}
                  {info.os === "android" ? "superior direito" : "da tela"} do{" "}
                  {appName}
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-xs font-bold">
                  2
                </span>
                <span>
                  Escolha{" "}
                  <strong>
                    {info.os === "ios"
                      ? "“Abrir no navegador externo”"
                      : "“Abrir no navegador”"}
                  </strong>
                </span>
              </li>
            </ol>
            <p className="text-muted-foreground">
              Ou copie o link e cole no Safari ou no Chrome.
            </p>
            <Button
              variant="outline"
              className="h-11 w-full rounded-xl bg-background"
              onClick={copyLink}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Link copiado!" : "Copiar link"}
            </Button>
          </div>
        )}

        <div className="grid gap-2">
          <Button className="h-12 rounded-xl text-base" onClick={openOutside}>
            Abrir no navegador
          </Button>
          <Button
            variant="ghost"
            className="h-11 rounded-xl text-muted-foreground"
            onClick={stayHere}
          >
            Continuar aqui
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
