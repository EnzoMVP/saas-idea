// Contrato de sessão usado por todas as áreas logadas. Implementação: Better Auth (ver src/lib/auth/server.ts).
import "server-only";
import type { schema } from "@capaki/db";

export type Store = typeof schema.stores.$inferSelect;

export interface SellerSession {
  userId: string;
  email: string;
  name: string;
  isAdmin: boolean;
  /** null enquanto a vendedora não criou a loja (primeiro passo do onboarding). */
  store: Store | null;
}

/** Sessão atual ou null. */
export async function getSellerSession(): Promise<SellerSession | null> {
  throw new Error("auth: getSellerSession ainda não implementado");
}

/**
 * Exige vendedora logada COM loja criada. Redireciona para /entrar (sem sessão)
 * ou /painel/comecar (sem loja). Use com `withStore(store.id, ...)` para acessar dados.
 */
export async function requireSeller(): Promise<
  SellerSession & { store: Store }
> {
  throw new Error("auth: requireSeller ainda não implementado");
}

/** Exige admin da plataforma; senão 404. */
export async function requireAdmin(): Promise<SellerSession> {
  throw new Error("auth: requireAdmin ainda não implementado");
}
