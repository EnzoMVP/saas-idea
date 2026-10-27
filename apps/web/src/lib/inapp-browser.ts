// Detecção do navegador interno do Instagram/Facebook/Threads (spec §4.1, pesquisa §17) e links de fuga.
// Funções puras: rodam no servidor (header User-Agent) e no navegador (navigator.userAgent).

export type InAppApp = "instagram" | "facebook" | "threads";
export type MobileOs = "android" | "ios" | "other";

export interface InAppBrowserInfo {
  /** null = navegador normal (Chrome, Safari, WhatsApp abre no navegador do sistema). */
  app: InAppApp | null;
  os: MobileOs;
}

export function detectOs(ua: string): MobileOs {
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "other";
}

export function detectInAppBrowser(
  ua: string | null | undefined,
): InAppBrowserInfo {
  const s = ua ?? "";
  const os = detectOs(s);
  let app: InAppApp | null = null;
  if (/Instagram/i.test(s)) app = "instagram";
  else if (/Barcelona|Threads/i.test(s)) app = "threads";
  else if (/FBAN|FBAV|FB_IAB|FB4A|FBIOS|FBSN|Messenger/i.test(s))
    app = "facebook";
  return { app, os };
}

export const IN_APP_LABELS: Record<InAppApp, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  threads: "Threads",
};

/**
 * Android: abre a mesma URL no Chrome. Se o Chrome não existir, o sistema usa o fallback (a própria URL),
 * que abre no navegador padrão.
 */
export function androidChromeIntentUrl(url: string): string {
  const u = new URL(url);
  const scheme = u.protocol.replace(":", "");
  const rest = `${u.host}${u.pathname}${u.search}${u.hash}`;
  return `intent://${rest}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/** iOS: esquema não oficial que pede ao sistema para abrir no Safari (sem garantia; usar só em botão). */
export function iosSafariUrl(url: string): string {
  const u = new URL(url);
  const scheme = u.protocol === "http:" ? "x-safari-http" : "x-safari-https";
  return `${scheme}://${u.host}${u.pathname}${u.search}${u.hash}`;
}
