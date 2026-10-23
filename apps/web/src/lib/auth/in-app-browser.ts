// Navegador interno do Instagram/Facebook/Threads (pesquisa técnica §17).
// O Google bloqueia login em webviews (`disallowed_useragent`), então as telas de login escondem o botão.
// Puro: roda no servidor (header user-agent) e no navegador.

export type InAppBrowser = "instagram" | "facebook" | "threads";

export function detectInAppBrowser(
  userAgent: string | null | undefined,
): InAppBrowser | null {
  if (!userAgent) return null;
  if (/Instagram/i.test(userAgent)) return "instagram";
  if (/Barcelona|Threads/i.test(userAgent)) return "threads";
  if (/FBAN|FBAV|FB_IAB|FB4A|FBIOS|Messenger/i.test(userAgent))
    return "facebook";
  return null;
}

export function isAndroid(userAgent: string | null | undefined): boolean {
  return !!userAgent && /Android/i.test(userAgent);
}

/** Link `intent://` que abre a URL no Chrome do Android (com volta para a própria URL se falhar). */
export function androidChromeIntent(url: string): string {
  const parsed = new URL(url);
  const path = `${parsed.host}${parsed.pathname}${parsed.search}`;
  const scheme = parsed.protocol.replace(":", "");
  return `intent://${path}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

export const IN_APP_LABELS: Record<InAppBrowser, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  threads: "Threads",
};
