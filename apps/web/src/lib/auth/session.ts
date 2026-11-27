// Contrato de sessão usado por todas as áreas logadas. Implementação: Better Auth (src/lib/auth/server.ts).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./server";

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
 * a vendedora da loja demo fica "logada" sem passar pelo login (quando não há sessão real).
 * Ignorado em produção.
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

/** Loja da usuária (uma por usuária). Conexão de sistema: a loja ainda não é conhecida para o RLS. */
async function storeOfUser(userId: string): Promise<Store | null> {
  const [store] = await getSystemDb()
    .select()
    .from(schema.stores)
    .where(eq(schema.stores.ownerUserId, userId));
  return store ?? null;
}

function hasAdminRole(role: string | null | undefined): boolean {
  return (role ?? "")
    .split(",")
    .map((r) => r.trim())
    .includes("admin");
}

/** Sessão atual ou null. Memorizada por requisição. */
export const getSellerSession = cache(
  async (): Promise<SellerSession | null> => {
    const result = await auth.api.getSession({ headers: await headers() });
    if (result) {
      const { user } = result;
      return {
        userId: user.id,
        email: user.email,
        name: user.name,
        isAdmin: hasAdminRole(user.role),
        store: await storeOfUser(user.id),
      };
    }
    return devFakeSession();
  },
);

/**
 * Exige vendedora logada COM loja criada. Redireciona para /entrar (sem sessão)
 * ou /painel/comecar (sem loja). Use com `withStore(store.id, ...)` para acessar dados.
 */
export async function requireSeller(): Promise<
  SellerSession & { store: Store }
> {
  const session = await getSellerSession();
  if (!session) redirect("/entrar");
  // Admin sem loja (conta só da plataforma) vai ao admin; a assinatura continua em /painel/comecar.
  if (!session.store) redirect(session.isAdmin ? "/admin" : "/painel/comecar");
  return { ...session, store: session.store };
}

/** Exige admin da plataforma; senão 404. */
export async function requireAdmin(): Promise<SellerSession> {
  const session = await getSellerSession();
  if (!session?.isAdmin) notFound();
  return session;
}
