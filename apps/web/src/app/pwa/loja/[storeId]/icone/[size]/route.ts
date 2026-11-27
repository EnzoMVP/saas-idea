// GET /pwa/loja/{storeId}/icone/{size}: ícone do painel na tela inicial = foto de perfil da loja, em
// PNG quadrado (o iPhone não aceita outro formato no apple-touch-icon). `?m=1`: versão "maskable" (a
// foto no miolo seguro de 80%, sobre branco, para o Android recortar no formato dele).
// Loja sem foto: o ícone da Capricha.

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { bucket, s3 } from "@capaki/storage";
import sharp from "sharp";
import { publicUrl } from "@/lib/public-url";
import {
  loadStoreApp,
  STORE_ICON_SIZES,
  type StoreIconSize,
} from "@/lib/pwa/store-app";

const fallback = (request: Request, size: StoreIconSize) =>
  Response.redirect(
    publicUrl(request, size === 180 ? "/apple-icon.png" : `/pwa-icon/${size}`),
    302,
  );

export async function GET(
  request: Request,
  ctx: RouteContext<"/pwa/loja/[storeId]/icone/[size]">,
) {
  const { storeId, size: raw } = await ctx.params;
  const size = STORE_ICON_SIZES.find((s) => String(s) === raw);
  if (!size) return new Response("Não encontrado", { status: 404 });
  const store = await loadStoreApp(storeId);
  if (!store?.avatarKey) return fallback(request, size);

  try {
    const res = await s3().send(
      new GetObjectCommand({ Bucket: bucket(), Key: store.avatarKey }),
    );
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) return fallback(request, size);
    const maskable = new URL(request.url).searchParams.get("m") === "1";
    const inner = maskable ? Math.round(size * 0.8) : size;
    let image = sharp(bytes)
      .rotate()
      .resize(inner, inner, { fit: "cover" })
      .flatten({ background: "#ffffff" });
    if (maskable) {
      const pad = Math.floor((size - inner) / 2);
      image = image.extend({
        top: pad,
        left: pad,
        bottom: size - inner - pad,
        right: size - inner - pad,
        background: "#ffffff",
      });
    }
    const png = await image.png().toBuffer();
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        // A URL leva a versão da loja (?v=): trocar a foto gera outra URL.
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return fallback(request, size);
  }
}
