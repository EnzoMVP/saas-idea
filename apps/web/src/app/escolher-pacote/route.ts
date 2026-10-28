// "Comprar" da landing: guarda o pacote e leva a quem ainda não tem conta para o cadastro.
// Quem já está logada vai direto para os créditos com o pacote marcado.
import { type NextRequest, NextResponse } from "next/server";
import { withNext } from "@/lib/auth/redirect";
import { getSellerSession } from "@/lib/auth/session";
import {
  CHOSEN_PACK_COOKIE,
  CHOSEN_PACK_MAX_AGE_S,
  chosenPackHref,
  parseChosenPack,
} from "@/lib/credits/chosen-pack";

export async function GET(request: NextRequest) {
  const pack = parseChosenPack(request.nextUrl.searchParams.get("pacote"));
  if (!pack) return NextResponse.redirect(new URL("/#precos", request.url));

  const credits = chosenPackHref(pack.key);
  const session = await getSellerSession();
  const target = session ? credits : withNext("/cadastro", credits);
  const response = NextResponse.redirect(new URL(target, request.url));
  response.cookies.set(CHOSEN_PACK_COOKIE, pack.key, {
    path: "/",
    maxAge: CHOSEN_PACK_MAX_AGE_S,
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  });
  return response;
}
