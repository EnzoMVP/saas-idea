// Playwright da loja pública. Pré-requisitos: banco com `pnpm db:seed` + capas do dev-seed
// (apps/web/src/lib/storefront/dev-seed.mts) e o servidor em :3004 (ou STOREFRONT_URL).
// DATABASE_URL no ambiente (o mesmo banco do servidor): o teste "loja sem aceitar pedidos" prepara o saldo.
// Rodar: pnpm exec playwright test -c apps/web/e2e/storefront/playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

const out =
  process.env.STOREFRONT_E2E_OUT ?? "../../../../test-results/storefront";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  outputDir: `${out}/artifacts`,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.STOREFRONT_URL ?? "http://localhost:3004",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
  projects: [
    // iPhone emulado no Chromium (WebKit não está instalado nesta máquina).
    {
      name: "iphone",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    { name: "pixel", use: { ...devices["Pixel 7"] } },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
