// Fumaça: abre as telas principais (pública, painel da vendedora e admin) num build de produção e falha se alguma
// quebrar: erro 500, página "Algo deu errado", exceção no navegador, erro do React ou código aparecendo como texto.
// Roda no CI depois do build. Local: `pnpm --filter @capaki/web build && pnpm --filter @capaki/web start`, depois
//   ADMIN_EMAILS=fumaca@capaki.dev pnpm --filter @capaki/web exec playwright test -c e2e/smoke
// O servidor precisa ter ADMIN_EMAILS=fumaca@capaki.dev (a conta de teste nasce admin) e o `pnpm db:seed`.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  outputDir: "./.results",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  globalSetup: "./setup.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "celular",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 } },
    },
    {
      name: "computador",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
