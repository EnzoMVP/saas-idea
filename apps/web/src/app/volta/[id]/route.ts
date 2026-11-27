// Link dos e-mails de reconquista (§5.4.3): lembra do contato neste navegador e leva ao próximo passo
// (cadastro já preenchido, ou a escolha do plano para quem já tem conta). A oferta, se houver, já vale
// pela pessoa: não depende deste link.

import { findLeadForLink } from "@capaki/orders";
import { type NextRequest, NextResponse } from "next/server";
import { withNext } from "@/lib/auth/redirect";
import { getSellerSession } from "@/lib/auth/session";
import { LEAD_COOKIE, LEAD_MAX_AGE_S } from "@/lib/leads";
import { publicUrl } from "@/lib/public-url";

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/volta/[id]">,
) {
  const { id } = await ctx.params;
  const lead = await findLeadForLink(id);
  const session = await getSellerSession();
  const target = session
    ? "/painel/comecar"
    : !lead
      ? "/comecar"
      : lead.hasAccount
        ? withNext("/entrar", "/painel/comecar")
        : withNext("/cadastro", "/painel/comecar");
  const response = NextResponse.redirect(publicUrl(request, target));
  if (lead)
    response.cookies.set(LEAD_COOKIE, lead.id, {
      path: "/",
      maxAge: LEAD_MAX_AGE_S,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  return response;
}
