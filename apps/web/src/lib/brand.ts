/** Nome da plataforma (Capricha; pode ser trocado por NEXT_PUBLIC_BRAND_NAME). */
export const BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Capricha";
export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

/**
 * Site de verdade (indexável). O ambiente de teste (teste.lojacapricha.com.br) e o local não aparecem no
 * Google: robots.txt bloqueia tudo, meta noindex e cabeçalho X-Robots-Tag.
 */
export const IS_INDEXABLE_SITE = /^https:\/\/(?!teste\.|staging\.)/.test(
  APP_URL,
);
