import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Testes de integração usam o Postgres do .env da raiz (cada worktree tem o próprio banco).
const envFile = new URL("../../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);
// Nunca o Mercado Pago de verdade nos testes (o .env pode ter chaves de teste ou de produção):
// sem token, a assinatura e os pagamentos são simulados.
delete process.env.MERCADOPAGO_ACCESS_TOKEN;
delete process.env.MERCADOPAGO_WEBHOOK_SECRET;

export default defineConfig({
  test: {
    // As lojas de teste são isoladas, mas os testes de concorrência ficam mais legíveis em série.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
