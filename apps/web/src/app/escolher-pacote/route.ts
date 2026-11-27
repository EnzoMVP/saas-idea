// "Comprar" da landing: guarda o pacote e leva quem ainda não tem conta primeiro ao contato (e-mail e WhatsApp,
// /comecar) e depois ao cadastro (que volta
// para a primeira compra). Sem loja: primeira compra no primeiro uso (§5.4.1). Com loja: créditos com o pacote marcado.

import { type NextRequest, NextResponse } from "next/server";
import { withNext } from "@/lib/auth/redirect";
import { getSellerSession } from "@/lib/auth/session";
import {
  CHOSEN_PACK_COOKIE,
  CHOSEN_PACK_MAX_AGE_S,
  chosenPackHref,
  firstPurchaseHref,
  parseChosenPack,
} from "@/lib/credits/chosen-pack";
import { readLead } from "@/lib/leads";
import { publicUrl } from "@/lib/public-url";

export async function GET(request: NextRequest) {
  const pack = parseChosenPack(request.nextUrl.searchParams.get("pacote"));
  if (!pack) return NextResponse.redirect(publicUrl(request, "/#precos"));

  const session = await getSellerSession();
  // Depois do cadastro/login o destino precisa ser uma página (o router do cliente não segue rota de API):
  // o primeiro uso manda para os créditos quem já tem loja.
  // Contato já deixado neste navegador ("Criar minha loja"): não pede de novo, vai ao cadastro.
  const target = !session
    ? withNext(
        (await readLead()) ? "/cadastro" : "/comecar",
        firstPurchaseHref(pack.key),
      )
    : session.store
      ? chosenPackHref(pack.key)
      : firstPurchaseHref(pack.key);
  const response = NextResponse.redirect(publicUrl(request, target));
  response.cookies.set(CHOSEN_PACK_COOKIE, pack.key, {
    path: "/",
    maxAge: CHOSEN_PACK_MAX_AGE_S,
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  });
  return response;
}
