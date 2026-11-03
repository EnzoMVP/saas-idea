// Ícones do PWA: o caderno Capricha sobre fundo creme, com margem segura para ícone "maskable".
import { ImageResponse } from "next/og";
import { BRAND_COLORS, brandIconSvg, svgDataUri } from "@/lib/brand-assets";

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
  const inner = Math.round(size * 0.72);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: BRAND_COLORS.cream,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: ImageResponse (satori) só aceita <img> */}
      <img
        src={svgDataUri(brandIconSvg())}
        width={inner}
        height={inner}
        alt=""
      />
    </div>,
    { width: size, height: size },
  );
}
