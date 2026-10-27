// Formato do manifesto que o seed grava e os testes leem.
import { tmpdir } from "node:os";
import { join } from "node:path";

export const PREFIX = "e2e-orders-";
export const PROJECTS = ["mobile", "desktop"] as const;
export type ProjectName = (typeof PROJECTS)[number];
export const ROLES = ["lista", "acoes", "espera", "loja"] as const;
export type Role = (typeof ROLES)[number];

export const MANIFEST_DIR = join(tmpdir(), "capaki-e2e-orders");
export const MANIFEST = join(MANIFEST_DIR, "seed.json");

export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Strict" | "Lax" | "None";
}

export interface SeedOrder {
  id: string;
  number: number;
  token: string;
  itemIds: string[];
  customerName: string;
  /** Normalizado (só dígitos com 55). */
  customerWhatsapp: string;
}

export interface SeedStore {
  slug: string;
  name: string;
  storeId: string;
  productId: string;
  whatsapp: string;
  /** Cookies da sessão da vendedora (vazio para a loja pública, que não precisa de login). */
  cookies: Cookie[];
  orders: Record<string, SeedOrder>;
}

export type Manifest = Record<ProjectName, Record<Role, SeedStore>>;
