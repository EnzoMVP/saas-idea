// Download do PDF (pedido inteiro ou ?item=<id>) por URL assinada de 5 minutos.

import { signedGetUrl } from "@capaki/storage";
import { type NextRequest, NextResponse } from "next/server";
import { requireSeller } from "@/lib/auth/session";
import { getPdfKey } from "@/lib/orders/panel";
import { publicUrl } from "@/lib/public-url";

const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/painel/pedidos/[id]/pdf">,
): Promise<Response> {
  const { store } = await requireSeller();
  const { id } = await ctx.params;
  const item = request.nextUrl.searchParams.get("item");
  if (!UUID.test(id) || (item && !UUID.test(item)))
    return new Response("Não encontrado", { status: 404 });
  const pdf = await getPdfKey(store.id, id, item ?? undefined);
  if (!pdf)
    return NextResponse.redirect(publicUrl(request, `/painel/pedidos/${id}`));
  return NextResponse.redirect(await signedGetUrl(pdf.key, 300, pdf.fileName));
}
