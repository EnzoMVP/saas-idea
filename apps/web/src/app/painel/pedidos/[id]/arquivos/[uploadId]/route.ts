// Download do miolo/envelope que a cliente enviou ("faça você mesmo"), como veio, por URL assinada de 5 minutos.
import { signedGetUrl } from "@capaki/storage";
import { type NextRequest, NextResponse } from "next/server";
import { requireSeller } from "@/lib/auth/session";
import { getCustomerFileKey } from "@/lib/orders/panel";

const UUID = /^[0-9a-f-]{36}$/i;

/** Nome seguro para o cabeçalho de download (sem acentos nem caracteres de controle). */
function asciiName(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^ -~]/g, "_")
    .trim();
  return clean || "arquivo";
}

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/painel/pedidos/[id]/arquivos/[uploadId]">,
): Promise<Response> {
  const { store } = await requireSeller();
  const { id, uploadId } = await ctx.params;
  if (!UUID.test(id) || !UUID.test(uploadId))
    return new Response("Não encontrado", { status: 404 });
  const file = await getCustomerFileKey(store.id, id, uploadId);
  if (!file)
    return NextResponse.redirect(new URL(`/painel/pedidos/${id}`, request.url));
  return NextResponse.redirect(
    await signedGetUrl(file.key, 300, asciiName(file.fileName)),
  );
}
