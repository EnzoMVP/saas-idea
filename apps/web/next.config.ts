import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
