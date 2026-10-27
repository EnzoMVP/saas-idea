// Testes e2e da landing, páginas jurídicas e admin.
// Rodar: pnpm --filter @capaki/web exec playwright test -c e2e/landing-admin
// Requer o servidor em E2E_BASE_URL (padrão http://localhost:3006) com DEV_FAKE_ADMIN=1.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  outputDir: "./.results",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  globalSetup: "./seed.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3006",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
