// E2E de pedidos e créditos: painel (lista, detalhe, aprovar, recusar, status, PDF, correção de item),
// pedido em espera + compra de créditos simulada, tela de créditos e o lado da cliente (/{slug} e
// /pedido/[token]).
// Pré-requisitos: banco migrado com `pnpm db:seed-fonts` (fontes no S3), servidor e worker rodando
// com o mesmo .env (o worker gera miniaturas e PDF), MERCADOPAGO_ACCESS_TOKEN vazio (compra simulada):
//   pnpm --filter @capaki/web exec next dev --port 3102
//   pnpm --filter @capaki/worker dev
//   pnpm --filter @capaki/web exec playwright test -c e2e/orders
// O globalSetup (seed.ts) recria as lojas "e2e-orders-*" e cria/entra com as vendedoras pela API do
// Better Auth, então o servidor precisa estar no ar antes. Sem rede para o Cloudflare, deixe as
// chaves do Turnstile vazias (fora de produção o servidor aceita sem captcha).
// E2E_BASE_URL muda a porta; PW_CHROMIUM_PATH aponta um Chromium já instalado.
import { tmpdir } from "node:os";
import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.e2e\.ts$/,
  outputDir: `${process.env.SCREENSHOT_DIR ?? tmpdir()}/pw-orders/results`,
  timeout: 120_000,
  // Em `next dev` a primeira visita a cada rota compila: dá folga.
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  globalSetup: "./seed.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3102",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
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
