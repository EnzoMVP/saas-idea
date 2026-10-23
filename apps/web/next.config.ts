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
    "@capaki/print-engine",
    "@capaki/queue",
    "@capaki/storage",
  ],
  serverExternalPackages: ["pg-boss", "sharp"],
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
