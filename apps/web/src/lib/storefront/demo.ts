// Loja de demonstração da Capricha (spec §4.8): uma loja de verdade, mas sem pedido real. Ela mostra à vendedora
// como a cliente vê a loja; no fim do pedido, leva a "Quero minha loja assim" (contato primeiro, §5.4.1).
// NEXT_PUBLIC: o carrinho (cliente) e o servidor leem o mesmo valor.
import { PLATFORM_STORE_SLUGS } from "@capaki/domain";

export const DEMO_STORE_SLUG =
  process.env.NEXT_PUBLIC_DEMO_STORE_SLUG?.trim() || null;

/** Loja de demonstração: a configurada ou qualquer loja da plataforma (a trava vale mesmo sem a variável). */
export function isDemoStoreSlug(slug: string): boolean {
  return (
    (!!DEMO_STORE_SLUG && slug === DEMO_STORE_SLUG) ||
    PLATFORM_STORE_SLUGS.includes(slug)
  );
}

/** "Quero minha loja assim": contato primeiro, marcado como vindo da loja demo. */
export const DEMO_SIGNUP_HREF = "/comecar?origem=loja-demo";
