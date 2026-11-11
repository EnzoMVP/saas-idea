// Pacote escolhido na landing antes de existir conta. Fica num cookie até a vendedora comprar,
// para sobreviver ao cadastro e ao primeiro uso (que passam por várias telas).
import { type CreditPack, findCreditPack } from "@capaki/domain";
import { cookies } from "next/headers";

export const CHOSEN_PACK_COOKIE = "capaki_pacote";
export const CHOSEN_PACK_MAX_AGE_S = 60 * 60 * 24 * 30;

export function parseChosenPack(raw: unknown): CreditPack | null {
  return typeof raw === "string" ? (findCreditPack(raw) ?? null) : null;
}

/** Pacote escolhido: o da URL (?pacote=) tem prioridade sobre o do cookie. */
export async function readChosenPack(
  fromUrl?: string | string[],
): Promise<CreditPack | null> {
  const url = parseChosenPack(Array.isArray(fromUrl) ? fromUrl[0] : fromUrl);
  if (url) return url;
  return parseChosenPack((await cookies()).get(CHOSEN_PACK_COOKIE)?.value);
}

/** Quem já tem loja: o plano fica em Créditos (§5.5). */
export function chosenPackHref(_key: string): string {
  return "/painel/creditos#plano";
}

/** Primeira compra, antes da loja (§5.4.1). */
export function firstPurchaseHref(key: string): string {
  return `/painel/comecar?pacote=${key}#pacote-${key}`;
}
