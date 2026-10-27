import type { MetadataRoute } from "next";
import { BRAND_NAME } from "@/lib/brand";

// PWA do painel da vendedora (spec §6.1): instalável na tela inicial; notificações pelo /sw.js.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND_NAME} · painel`,
    short_name: BRAND_NAME,
    description: "Pedidos, capas e créditos da sua loja.",
    lang: "pt-BR",
    start_url: "/painel",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fcf6ef",
    theme_color: "#ffffff",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png" },
      {
        src: "/pwa-icon/512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
