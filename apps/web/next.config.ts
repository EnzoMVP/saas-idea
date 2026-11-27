import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build autocontido para a imagem Docker (VPS); rastreia arquivos a partir da raiz do monorepo.
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // Imagens já chegam otimizadas do armazenamento (web.webp/thumb.webp) via Cloudflare: poupa CPU da VPS.
  images: { unoptimized: true },
  // Teste no celular pela rede local (pnpm dev:lan): o dev server aceita o IP do PC.
  allowedDevOrigins: process.env.DEV_LAN_HOST
    ? [process.env.DEV_LAN_HOST]
    : undefined,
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
      // Segurança em todas as páginas: ninguém abre o site dentro de um iframe de outro (clickjacking no painel),
      // sem "adivinhar" tipo de arquivo, referência só com a origem para fora, sem câmera/microfone/localização.
      // (Os campos do cartão do Mercado Pago e o Turnstile são iframes DELES dentro do site: não são afetados.)
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains",
                },
              ]
            : []),
          // Ambiente de teste (teste.lojacapricha.com.br) e local: fora do Google.
          ...(/^https:\/\/(?!teste\.|staging\.)/.test(
            process.env.NEXT_PUBLIC_APP_URL ?? "",
          )
            ? []
            : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
        ],
      },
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
