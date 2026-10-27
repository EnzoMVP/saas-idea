// Arquivo de uma fonte. Plataforma: público. Loja: só com `?loja=<storeId>` da loja dona (RLS).
// O conteúdo de um id nunca muda (troca de arquivo = id ou `v` novo), então o cache é imutável.
import { getObjectBytes } from "@capaki/storage";
import type { NextRequest } from "next/server";
import { isUuid } from "@/lib/fonts/ids";
import { resolveFontFile } from "@/lib/fonts/server";

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/fonts/[id]">,
) {
  const { id } = await ctx.params;
  const fontId = decodeURIComponent(id);
  const loja = request.nextUrl.searchParams.get("loja");
  const storeId = loja && isUuid(loja) ? loja : null;

  const ref = await resolveFontFile(fontId, storeId);
  if (!ref) return new Response("Fonte não encontrada", { status: 404 });

  let bytes: Uint8Array;
  try {
    bytes = await getObjectBytes(ref.fileKey);
  } catch {
    return new Response("Fonte não encontrada", { status: 404 });
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": ref.contentType,
      "cache-control": storeId
        ? "private, max-age=31536000, immutable"
        : "public, max-age=31536000, immutable",
      "access-control-allow-origin": "*",
    },
  });
}
