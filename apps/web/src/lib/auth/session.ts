// Contrato de sessão usado por todas as áreas logadas. Implementação real: Better Auth (módulo de auth).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { eq } from "drizzle-orm";

export type Store = typeof schema.stores.$inferSelect;

export interface SellerSession {
  userId: string;
  email: string;
  name: string;
  isAdmin: boolean;
  /** null enquanto a vendedora não criou a loja (primeiro passo do onboarding). */
  store: Store | null;
}

/**
 * Atalho SÓ de desenvolvimento: com DEV_FAKE_SELLER_SLUG=ana-papelaria no .env.local,
 * a vendedora da loja demo fica "logada" sem passar pelo login. Ignorado em produção.
 */
async function devFakeSession(): Promise<SellerSession | null> {
  const slug = process.env.DEV_FAKE_SELLER_SLUG;
  if (!slug || process.env.NODE_ENV === "production") return null;
  const [store] = await getSystemDb()
    .select()
    .from(schema.stores)
    .where(eq(schema.stores.slug, slug));
  if (!store) return null;
  return {
    userId: store.ownerUserId,
    email: "demo@example.com",
    name: "Vendedora Demo",
    isAdmin: process.env.DEV_FAKE_ADMIN === "1",
    store,
  };
}

/** Sessão atual ou null. */
export async function getSellerSession(): Promise<SellerSession | null> {
  const fake = await devFakeSession();
  if (fake) return fake;
  throw new Error("auth: getSellerSession ainda não implementado");
}

/**
 * Exige vendedora logada COM loja criada. Redireciona para /entrar (sem sessão)
 * ou /painel/comecar (sem loja). Use com `withStore(store.id, ...)` para acessar dados.
 */
export async function requireSeller(): Promise<
  SellerSession & { store: Store }
> {
  const session = await getSellerSession();
  if (!session?.store)
    throw new Error("auth: requireSeller ainda não implementado");
  return { ...session, store: session.store };
}

/** Exige admin da plataforma; senão 404. */
export async function requireAdmin(): Promise<SellerSession> {
  const session = await getSellerSession();
  if (!session?.isAdmin)
    throw new Error("auth: requireAdmin ainda não implementado");
  return session;
}
