// Ícones do PWA: o ícone de app da Capricha (recorte da identidade visual).
import { ImageResponse } from "next/og";
import { BRAND_CREAM, brandImageDataUri } from "@/lib/brand-images";

const SIZES = [192, 512] as const;

export function generateStaticParams() {
  return SIZES.map((size) => ({ size: String(size) }));
}

export async function GET(
  _request: Request,
  ctx: RouteContext<"/pwa-icon/[size]">,
) {
  const { size: raw } = await ctx.params;
  const size = SIZES.find((s) => String(s) === raw);
  if (!size) return new Response("Not found", { status: 404 });
  const icon = await brandImageDataUri("capricha-icone.png");
  // Margem segura para ícone "maskable": o caderno ocupa ~62% da altura.
  const h = Math.round(size * 0.62);
  const w = Math.round((h * 132) / 187);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: BRAND_CREAM,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: ImageResponse (satori) só aceita <img> */}
      <img src={icon} width={w} height={h} alt="" />
    </div>,
    { width: size, height: size },
  );
}
