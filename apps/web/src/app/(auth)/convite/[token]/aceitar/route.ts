// "Quero meu mês grátis" do convite (§5.4.4): guarda o convite e segue para o contato/cadastro, ou direto para o
// primeiro uso de quem já está logada (lá o convite é ligado à conta).

import { findTrialInviteForLink } from "@capaki/orders";
import { type NextRequest, NextResponse } from "next/server";
import { withNext } from "@/lib/auth/redirect";
import { getSellerSession } from "@/lib/auth/session";
import { readLead } from "@/lib/leads";
import { publicUrl } from "@/lib/public-url";
import {
  TRIAL_INVITE_COOKIE,
  TRIAL_INVITE_MAX_AGE_S,
} from "@/lib/trial/invite-cookie";

const FIRST_USE = "/painel/comecar";

export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/convite/[token]/aceitar">,
) {
  const { token } = await params;
  const found = await findTrialInviteForLink(token);
  if (!found || found.state === "closed")
    return NextResponse.redirect(publicUrl(request, `/convite/${token}`));
  const session = await getSellerSession();
  // Já usado: só a dona da conta continua (entra e o primeiro uso confere).
  const target = session
    ? FIRST_USE
    : found.state === "used"
      ? withNext("/entrar", FIRST_USE)
      : withNext((await readLead()) ? "/cadastro" : "/comecar", FIRST_USE);
  const response = NextResponse.redirect(publicUrl(request, target));
  response.cookies.set(TRIAL_INVITE_COOKIE, token, {
    path: "/",
    maxAge: TRIAL_INVITE_MAX_AGE_S,
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  });
  return response;
}
