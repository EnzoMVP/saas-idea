// E2E da área de auth + painel. Usa um servidor já rodando:
//   pnpm --filter @capaki/web exec next dev --port 3001
//   pnpm exec playwright test -c apps/web/e2e/auth-panel/playwright.config.ts
// Screenshots vão para SCREENSHOT_DIR (padrão: pasta temporária do sistema).
import { tmpdir } from "node:os";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.e2e\.ts$/,
  timeout: 180_000,
  // Em `next dev` a primeira visita a cada rota compila: dá folga.
  expect: { timeout: 30_000 },
  workers: 1,
  outputDir: `${process.env.SCREENSHOT_DIR ?? tmpdir()}/pw-auth-panel`,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3001",
    locale: "pt-BR",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
});
