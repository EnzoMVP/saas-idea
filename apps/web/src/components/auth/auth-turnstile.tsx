"use client";

// Turnstile (Cloudflare) dos formulários de conta: cadastro e "esqueci minha senha". Quase sempre invisível;
// só pede um toque quando o Cloudflare desconfia. O token vai no cabeçalho `x-captcha-response`, que o plugin
// de captcha do better-auth confere no servidor (lib/auth/server.ts).
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useCallback, useRef } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export function useAuthTurnstile(action: string) {
  const widget = useRef<TurnstileInstance>(null);
  const token = useRef<string | null>(null);

  /** Cabeçalho para a chamada do authClient (vazio sem chave: desenvolvimento). */
  const headers = useCallback(async (): Promise<Record<string, string>> => {
    if (!SITE_KEY) return {};
    const t =
      token.current ??
      (await widget.current?.getResponsePromise(30_000).catch(() => null)) ??
      "";
    return { "x-captcha-response": t };
  }, []);

  /** O token vale uma vez: depois de cada envio, gera outro. */
  const reset = useCallback(() => {
    token.current = null;
    widget.current?.reset();
  }, []);

  const element = SITE_KEY ? (
    <Turnstile
      ref={widget}
      siteKey={SITE_KEY}
      onSuccess={(t) => {
        token.current = t;
      }}
      onExpire={() => {
        token.current = null;
      }}
      options={{
        action,
        appearance: "interaction-only",
        size: "flexible",
        language: "pt-br",
      }}
    />
  ) : null;

  return { element, headers, reset };
}
