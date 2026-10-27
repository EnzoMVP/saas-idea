import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build autocontido para a imagem Docker (VPS); rastreia arquivos a partir da raiz do monorepo.
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // Imagens já chegam otimizadas do armazenamento (web.webp/thumb.webp) via Cloudflare: poupa CPU da VPS.
  images: { unoptimized: true },
  // Pacotes do monorepo são TypeScript puro (sem build).
  transpilePackages: [
    "@capaki/db",
    "@capaki/domain",
    "@capaki/orders",
    "@capaki/print-engine",
    "@capaki/queue",
    "@capaki/storage",
  ],
  serverExternalPackages: ["pg-boss", "sharp", "web-push"],
  // Service worker de push: nunca em cache (nem no Cloudflare), escopo "/".
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
