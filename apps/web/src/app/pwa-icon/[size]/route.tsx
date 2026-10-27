// Ícones do PWA: um caderno com arame sobre fundo rosa, com margem segura para ícone "maskable".
import { ImageResponse } from "next/og";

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
  const u = size / 100;
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: "#c0475f",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "relative",
          width: 44 * u,
          height: 56 * u,
          borderRadius: 4 * u,
          background: "#fcf6ef",
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: -3 * u,
            top: 5 * u,
            bottom: 5 * u,
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              style={{
                width: 7 * u,
                height: 2.6 * u,
                borderRadius: 2 * u,
                background: "#3a1d22",
              }}
            />
          ))}
        </div>
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 10 * u,
            right: 7 * u,
            bottom: 12 * u,
            height: 4 * u,
            borderRadius: 2 * u,
            background: "#c0475f",
          }}
        />
      </div>
    </div>,
    { width: size, height: size },
  );
}
