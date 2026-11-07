// Cria (ou recria) a loja de demonstração da landing (spec §4.8): loja "Capricha" com produtos, capas,
// modelos prontos, foto e banner. Idempotente. Uso: pnpm demo:capricha (precisa de DATABASE_URL e do S3).
import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  SEED_STORE_SLUG: process.env.SEED_STORE_SLUG || "capricha",
  SEED_STORE_NAME: process.env.SEED_STORE_NAME || "Capricha",
  SEED_OWNER_ID: process.env.SEED_OWNER_ID || "capricha-demo",
};

for (const cmd of [
  "pnpm db:seed",
  "pnpm db:seed-fonts",
  "pnpm --filter @capaki/db exec tsx ../../apps/web/src/lib/storefront/dev-seed.mts",
]) {
  console.log(`> ${cmd}`);
  const r = spawnSync(cmd, { stdio: "inherit", shell: true, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
console.log(
  `Loja de demonstração pronta em /${env.SEED_STORE_SLUG}. Configure NEXT_PUBLIC_DEMO_STORE_SLUG=${env.SEED_STORE_SLUG}.`,
);
