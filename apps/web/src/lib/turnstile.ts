// Verificação do Cloudflare Turnstile no servidor (pesquisa técnica §15).
// Chaves de teste do .env.example sempre passam; em produção o token vale 300 s e é de uso único.
import "server-only";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileResult {
  success: boolean;
  errorCodes: string[];
}

interface SiteverifyResponse {
  success: boolean;
  "error-codes"?: string[];
  action?: string;
  hostname?: string;
}

/**
 * Valida o token. `expectedAction` confere a ação do widget quando informada.
 * Sem TURNSTILE_SECRET_KEY fora de produção, aceita (desenvolvimento sem rede).
 */
export async function verifyTurnstile(
  token: string,
  ip?: string | null,
  expectedAction?: string,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production")
      return { success: false, errorCodes: ["missing-secret"] };
    return { success: true, errorCodes: [] };
  }
  if (!token || token.length > 2048)
    return { success: false, errorCodes: ["missing-input-response"] };
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetch(SITEVERIFY, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as SiteverifyResponse;
    const codes = data["error-codes"] ?? [];
    if (!data.success) return { success: false, errorCodes: codes };
    if (expectedAction && data.action && data.action !== expectedAction)
      return { success: false, errorCodes: ["action-mismatch"] };
    return { success: true, errorCodes: codes };
  } catch {
    return { success: false, errorCodes: ["network-error"] };
  }
}
