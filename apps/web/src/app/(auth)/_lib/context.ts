import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { detectInAppBrowser, isAndroid } from "@/lib/auth/in-app-browser";
import { safeNextPath } from "@/lib/auth/redirect";
import { auth, isGoogleEnabled } from "@/lib/auth/server";

/** Dados comuns das telas de login/cadastro. Quem já está logada vai direto para o destino. */
export async function authPageContext(
  rawNext: string | string[] | undefined,
  { redirectIfLoggedIn = true } = {},
) {
  const next = safeNextPath(rawNext);
  const h = await headers();
  // Só sessão real (o atalho DEV_FAKE_SELLER_SLUG não deve esconder o login).
  if (redirectIfLoggedIn && (await auth.api.getSession({ headers: h })))
    redirect(next);
  const ua = h.get("user-agent");
  const inApp = detectInAppBrowser(ua);
  return {
    next,
    inApp,
    android: isAndroid(ua),
    // Google bloqueia login em webviews: esconde o botão (pesquisa técnica §17).
    showGoogle: isGoogleEnabled() && !inApp,
  };
}
