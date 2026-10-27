// Playwright do editor/3D. Suba o app antes: pnpm --filter @capaki/web exec next dev --port 3003
// Rodar: npx playwright test -c apps/web/e2e/editor/playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.pw\.ts$/,
  outputDir: "./.results",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3003",
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  projects: [
    {
      name: "celular",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: "computador",
      use: { viewport: { width: 1280, height: 800 } },
    },
  ],
});
