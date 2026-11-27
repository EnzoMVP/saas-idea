// "Não quero mais receber" com um clique pelo provedor de e-mail (List-Unsubscribe-Post, RFC 8058).
// Quem abre no navegador vai para a página, que pede a confirmação (robôs que só abrem links não descadastram).

import { unsubscribeLead } from "@capaki/orders";
import { type NextRequest, NextResponse } from "next/server";
import { publicUrl } from "@/lib/public-url";

export async function POST(
  _request: NextRequest,
  ctx: RouteContext<"/api/contato/sair/[id]">,
) {
  const { id } = await ctx.params;
  await unsubscribeLead(id);
  return new NextResponse(null, { status: 200 });
}

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/contato/sair/[id]">,
) {
  const { id } = await ctx.params;
  return NextResponse.redirect(publicUrl(request, `/contato/sair/${id}`));
}
