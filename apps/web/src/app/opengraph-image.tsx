import { ImageResponse } from "next/og";
import { BRAND_NAME } from "@/lib/brand";
import {
  BRAND_COLORS,
  BRAND_WORDMARK_RATIO,
  brandIconSvg,
  brandWordmarkSvg,
  svgDataUri,
} from "@/lib/brand-assets";

export const alt = `${BRAND_NAME}: sua cliente monta o produto, você só imprime`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = BRAND_COLORS.dark;
const ROSE = BRAND_COLORS.raspberry;
const PAPER = BRAND_COLORS.cream;

function Cover({
  rotate,
  background,
  label,
}: {
  rotate: number;
  background: string;
  label: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: 230,
        height: 310,
        borderRadius: 10,
        background,
        transform: `rotate(${rotate}deg)`,
        boxShadow: "0 30px 60px -20px rgba(58,29,34,.45)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: -9,
          top: 18,
          bottom: 18,
          width: 18,
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {Array.from({ length: 14 }, (_, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: argolas fixas
            key={i}
            style={{
              width: 18,
              height: 8,
              borderRadius: 8,
              border: "3px solid #c9a86a",
            }}
          />
        ))}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          background: "rgba(255,255,255,.88)",
          borderRadius: 10,
          padding: "14px 24px",
        }}
      >
        <div style={{ fontSize: 36, color: INK, fontStyle: "italic" }}>
          {label}
        </div>
        <div style={{ fontSize: 16, color: ROSE, letterSpacing: 6 }}>2027</div>
      </div>
    </div>
  );
}

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: `radial-gradient(circle at 15% 10%, #f8dfe0, ${PAPER} 55%)`,
        padding: "64px 72px",
        color: INK,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 640,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* biome-ignore lint/performance/noImgElement: ImageResponse (satori) só aceita <img> */}
          <img src={svgDataUri(brandIconSvg())} width={64} height={64} alt="" />
          {/* biome-ignore lint/performance/noImgElement: ImageResponse (satori) só aceita <img> */}
          <img
            src={svgDataUri(brandWordmarkSvg())}
            width={Math.round(58 * BRAND_WORDMARK_RATIO)}
            height={58}
            alt={BRAND_NAME}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 68, lineHeight: 1.05, fontWeight: 700 }}>
            Sua cliente monta o produto.
          </div>
          <div
            style={{
              fontSize: 68,
              lineHeight: 1.05,
              fontWeight: 700,
              color: ROSE,
              fontStyle: "italic",
            }}
          >
            Você só imprime.
          </div>
        </div>
        <div style={{ fontSize: 26, color: "#6b4a4f" }}>
          Agendas, cadernos e planners com PDF pronto para imprimir.
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", position: "absolute", left: 30 }}>
          <Cover rotate={-8} background="#cfe3d6" label="Lia" />
        </div>
        <div style={{ display: "flex", position: "absolute", left: 140 }}>
          <Cover rotate={6} background="#f4c9cf" label="Mariana" />
        </div>
      </div>
    </div>,
    size,
  );
}
