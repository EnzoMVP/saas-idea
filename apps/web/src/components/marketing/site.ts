import type { Metadata } from "next";
import { APP_URL, BRAND_NAME } from "@/lib/brand";

/** Rotas públicas indexáveis (landing + jurídico). Lojas nunca entram no sitemap. */
export const PUBLIC_ROUTES = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/termos", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacidade", changeFrequency: "yearly", priority: 0.3 },
] as const;

export const SIGNUP_HREF = "/cadastro";
export const LOGIN_HREF = "/entrar";
export const BUY_CREDITS_HREF = "/painel/creditos";

/** Host exibido nos exemplos de link da loja (em dev mostra um domínio de exemplo). */
export function displayHost(appUrl: string = APP_URL): string {
  try {
    const host = new URL(appUrl).host;
    if (!host.startsWith("localhost") && !host.startsWith("127.")) return host;
  } catch {
    // URL inválida: usa o exemplo abaixo.
  }
  return `${BRAND_NAME.toLowerCase().replace(/[^a-z0-9]/g, "")}.com.br`;
}

/**
 * Metadados de compartilhamento de uma página pública. O merge de metadata do Next é raso:
 * quem define `openGraph` substitui o objeto inteiro, então montamos tudo aqui (inclusive a imagem).
 */
export function socialMetadata(
  title: string,
  description: string,
  path: string,
): Pick<Metadata, "openGraph" | "twitter" | "alternates"> {
  const image = {
    url: "/opengraph-image",
    width: 1200,
    height: 630,
    alt: `${BRAND_NAME}: sua cliente monta a capa, você só imprime`,
  };
  return {
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: BRAND_NAME,
      title,
      description,
      url: path,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export function absoluteUrl(path: string, appUrl: string = APP_URL): string {
  return new URL(path, appUrl).toString();
}
