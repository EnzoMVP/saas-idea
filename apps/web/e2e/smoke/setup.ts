// Prepara a fumaça: cria (ou entra com) a conta de teste, que nasce admin por ADMIN_EMAILS, passa a loja demo do
// `pnpm db:seed` para ela (para ver o painel com produtos e pedidos) e anota os ids usados nas rotas com [id].
// Use só num banco de teste (CI ou local): a loja demo muda de dona.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getSystemDb, schema } from "@capaki/db";
import { request } from "@playwright/test";
import { eq } from "drizzle-orm";

export const SMOKE_EMAIL = "fumaca@capaki.dev";
const PASSWORD = "fumaca-12345";
export const STATE = resolve(__dirname, ".results/state.json");
export const IDS = resolve(__dirname, ".results/ids.json");

export default async function setup() {
  const env = resolve(__dirname, "../../.env.local");
  if (!process.env.DATABASE_URL && existsSync(env)) process.loadEnvFile(env);
  const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
  const slug = process.env.SEED_STORE_SLUG?.trim() || "ana-papelaria";

  const api = await request.newContext({
    baseURL,
    extraHTTPHeaders: { origin: baseURL },
  });
  let res = await api.post("/api/auth/sign-in/email", {
    data: { email: SMOKE_EMAIL, password: PASSWORD },
  });
  if (!res.ok()) {
    res = await api.post("/api/auth/sign-up/email", {
      data: { email: SMOKE_EMAIL, password: PASSWORD, name: "Fumaça" },
      // Só passa com a chave de teste do Turnstile (1x000…AA) ou sem Turnstile (CI).
      headers: { "x-captcha-response": "XXXX.DUMMY.TOKEN.XXXX" },
    });
    if (!res.ok())
      throw new Error(
        `fumaça: cadastro falhou ${res.status()} ${await res.text()}`,
      );
  }
  mkdirSync(resolve(__dirname, ".results"), { recursive: true });
  await api.storageState({ path: STATE });
  await api.dispose();

  const db = getSystemDb();
  const [user] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.email, SMOKE_EMAIL));
  if (!user) throw new Error("fumaça: conta não encontrada");
  if (!(user.role ?? "").includes("admin"))
    throw new Error(
      `fumaça: a conta não é admin; rode o servidor com ADMIN_EMAILS=${SMOKE_EMAIL}`,
    );
  const [store] = await db
    .update(schema.stores)
    .set({ ownerUserId: user.id })
    .where(eq(schema.stores.slug, slug))
    .returning();
  if (!store)
    throw new Error(`fumaça: loja ${slug} não existe; rode pnpm db:seed`);
  const [product] = await db
    .select({ id: schema.products.id })
    .from(schema.products)
    .where(eq(schema.products.storeId, store.id))
    .limit(1);
  const [order] = await db
    .select({ id: schema.orders.id })
    .from(schema.orders)
    .where(eq(schema.orders.storeId, store.id))
    .limit(1);
  const [art] = await db
    .select({ id: schema.coverArts.id })
    .from(schema.coverArts)
    .where(eq(schema.coverArts.storeId, store.id))
    .limit(1);
  writeFileSync(
    IDS,
    JSON.stringify({
      slug,
      storeId: store.id,
      productId: product?.id ?? null,
      orderId: order?.id ?? null,
      artId: art?.id ?? null,
    }),
  );
}
