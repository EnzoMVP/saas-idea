"use client";

// Convite para ativar notificações push no painel (pesquisa técnica §12).
// iPhone/iPad (iOS 16.4+): push só funciona com o painel adicionado à Tela de Início, e a
// permissão precisa ser pedida num toque (gesto do usuário).

import { Bell, BellRing, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { registerServiceWorker, urlBase64ToUint8Array } from "./register-sw";

type State =
  | "loading"
  | "unsupported"
  | "ios-install"
  | "prompt"
  | "subscribed"
  | "denied"
  | "dismissed";

const DISMISS_KEY = "capaki:push-dismissed";
const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function isIos(): boolean {
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function PushOptIn({
  variant = "banner",
}: {
  /** banner: pedidos, com "Agora não". card: configurações. home: Início, sem fechar; some só quando ativa. */
  variant?: "banner" | "card" | "home";
}) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported =
        VAPID &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;
      if (!supported) {
        if (VAPID && isIos() && !isStandalone()) return setState("ios-install");
        return setState("unsupported");
      }
      const reg = await registerServiceWorker();
      const sub = await reg?.pushManager.getSubscription();
      if (cancelled) return;
      if (sub) return setState("subscribed");
      if (Notification.permission === "denied") return setState("denied");
      if (variant === "banner" && readDismissed()) return setState("dismissed");
      setState("prompt");
    })().catch(() => setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [variant]);

  async function subscribe() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "prompt");
        return;
      }
      const reg =
        (await registerServiceWorker()) ??
        (await navigator.serviceWorker.ready);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID),
      });
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setState("subscribed");
      toast.success("Pronto! Você vai receber um aviso a cada pedido novo.");
    } catch {
      toast.error("Não foi possível ativar as notificações neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState("prompt");
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setState("dismissed");
  }

  if (state === "loading" || state === "unsupported" || state === "dismissed")
    return null;
  if (variant === "home") return homeNotice(state, subscribe, busy);
  if (variant === "banner" && (state === "subscribed" || state === "denied"))
    return null;

  if (state === "ios-install")
    return (
      <Shell onDismiss={variant === "banner" ? dismiss : undefined}>
        <Share className="mt-0.5 size-5 shrink-0 text-sky-700" aria-hidden />
        <div className="flex-1 text-sm">
          <p className="font-medium">Avisos de pedido no iPhone</p>
          <p className="text-muted-foreground">
            Toque em <strong>Compartilhar</strong> e depois em{" "}
            <strong>Adicionar à Tela de Início</strong>. Abra o painel pelo
            ícone novo e ative as notificações por lá.
          </p>
        </div>
      </Shell>
    );

  if (state === "denied")
    return (
      <Shell>
        <Bell
          className="mt-0.5 size-5 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <p className="flex-1 text-sm text-muted-foreground">
          As notificações estão bloqueadas neste navegador. Libere nas
          configurações do site para receber avisos de pedidos.
        </p>
      </Shell>
    );

  if (state === "subscribed")
    return (
      <Shell>
        <BellRing
          className="mt-0.5 size-5 shrink-0 text-emerald-700"
          aria-hidden
        />
        <p className="flex-1 text-sm">Notificações ativas neste aparelho.</p>
        <Button variant="ghost" size="sm" onClick={unsubscribe} disabled={busy}>
          Desativar
        </Button>
      </Shell>
    );

  return (
    <Shell onDismiss={variant === "banner" ? dismiss : undefined}>
      <BellRing className="mt-0.5 size-5 shrink-0 text-sky-700" aria-hidden />
      <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm">
          <span className="font-medium">
            Receba um aviso a cada pedido novo
          </span>
          <span className="block text-muted-foreground">
            Funciona com o celular bloqueado, sem depender do WhatsApp.
          </span>
        </p>
        <Button
          size="lg"
          onClick={subscribe}
          disabled={busy}
          className="self-start"
        >
          Ativar notificações
        </Button>
      </div>
    </Shell>
  );
}

function Shell({
  children,
  onDismiss,
}: {
  children: React.ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className="relative flex items-start gap-3 rounded-xl border bg-card p-3.5 pr-10">
      {children}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="absolute top-2 right-2 rounded-md p-1.5 text-muted-foreground hover:bg-muted"
          aria-label="Agora não"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/**
 * Aviso fixo do Início (§6.9): fica até ela ativar neste aparelho, como o "Coloque sua loja na tela inicial".
 * No iPhone fora do ícone não aparece: lá o aviso da tela inicial vem antes (push só funciona pelo ícone).
 */
function homeNotice(state: State, subscribe: () => void, busy: boolean) {
  if (state !== "prompt" && state !== "denied") return null;
  const denied = state === "denied";
  return (
    <section
      aria-labelledby="push-home-title"
      className="rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <BellRing className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="push-home-title" className="font-semibold leading-snug">
            Ative os avisos de pedido novo
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {denied
              ? "As notificações estão bloqueadas neste aparelho. Toque no cadeado ao lado do endereço (ou em Configurações do app) e permita as notificações."
              : "Seu celular avisa na hora que chega um pedido, mesmo bloqueado e sem depender do WhatsApp."}
          </p>
        </div>
      </div>
      {!denied && (
        <Button
          className="mt-4 h-11 w-full rounded-xl font-semibold"
          onClick={subscribe}
          disabled={busy}
        >
          <Bell />
          {busy ? "Ativando..." : "Ativar notificações"}
        </Button>
      )}
    </section>
  );
}
