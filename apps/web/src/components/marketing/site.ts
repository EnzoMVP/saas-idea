import type { Metadata } from "next";
import { APP_URL, BRAND_NAME } from "@/lib/brand";

/** Rotas públicas indexáveis (landing + jurídico). Lojas nunca entram no sitemap. */
export const PUBLIC_ROUTES = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/termos", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacidade", changeFrequency: "yearly", priority: 0.3 },
] as const;

export const SIGNUP_HREF = "/cadastro";
/**
 * "Criar loja" de toda a landing: a loja não é grátis. A vendedora começa escolhendo um pacote de
 * créditos (seção de preços, com a calculadora) e o pacote a leva ao cadastro e ao pagamento.
 */
export const CREATE_STORE_HREF = "/#precos";
export const LOGIN_HREF = "/entrar";
/** "Comprar" da landing: a rota guarda o pacote e leva ao cadastro (ou aos créditos, se logada). */
export function choosePackHref(key: string): string {
  return `/escolher-pacote?pacote=${key}`;
}

/** Loja de exemplo linkada no hero; sem a variável, o link não aparece (a loja pode não existir). */
const DEMO_STORE_SLUG = process.env.NEXT_PUBLIC_DEMO_STORE_SLUG?.trim();
export const DEMO_STORE_HREF = DEMO_STORE_SLUG ? `/${DEMO_STORE_SLUG}` : null;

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
    alt: `${BRAND_NAME}: sua cliente monta o produto, você só imprime`,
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
