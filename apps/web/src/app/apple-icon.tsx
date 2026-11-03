import { ImageResponse } from "next/og";
import { BRAND_COLORS, brandIconSvg, svgDataUri } from "@/lib/brand-assets";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
      <img src={svgDataUri(brandIconSvg())} width={136} height={136} alt="" />
    </div>,
    { ...size },
  );
}
