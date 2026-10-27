// Proxy (antigo middleware no Next 16). Checagem OTIMISTA de login só pelo cookie, para levar quem não
// está logada ao /entrar guardando o destino. A autorização de verdade fica em requireSeller/requireAdmin.
import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

function hasDevFakeSession(): boolean {
  return (
    !!process.env.DEV_FAKE_SELLER_SLUG && process.env.NODE_ENV !== "production"
  );
}

export function proxy(request: NextRequest) {
  if (!getSessionCookie(request) && !hasDevFakeSession()) {
    const { pathname, search } = request.nextUrl;
    const url = new URL("/entrar", request.url);
    if (pathname !== "/painel")
      url.searchParams.set("voltar", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // /admin fica de fora: lá quem não é admin recebe 404 (requireAdmin), sem revelar a rota.
  matcher: ["/painel/:path*"],
};
