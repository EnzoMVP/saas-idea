// Acesso ao manifesto do seed: lojas do projeto atual e login da vendedora.
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { type BrowserContext, type Page, test } from "@playwright/test";
import {
  MANIFEST,
  type Manifest,
  type ProjectName,
  type Role,
  type SeedOrder,
  type SeedStore,
} from "./manifest";

let cache: Manifest | null = null;

/** Loja semeada para o projeto em execução (mobile ou desktop). */
export function seedStore(role: Role): SeedStore {
  cache ??= JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest;
  const project = test.info().project.name as ProjectName;
  const store = cache[project]?.[role];
  if (!store) throw new Error(`seed sem loja ${role} para ${project}`);
  return store;
}

export function seedOrder(store: SeedStore, key: string): SeedOrder {
  const order = store.orders[key];
  if (!order) throw new Error(`seed sem pedido ${key} em ${store.slug}`);
  return order;
}

/** Entra como a vendedora da loja (cookies da sessão real do Better Auth). */
export async function loginAs(context: BrowserContext, role: Role) {
  const store = seedStore(role);
  await context.clearCookies();
  await context.addCookies(store.cookies);
  return store;
}

const shots = process.env.SCREENSHOT_DIR ?? `${tmpdir()}/pw-orders`;

export async function shot(page: Page, name: string, fullPage = false) {
  const project = test.info().project.name;
  await page.screenshot({
    path: `${shots}/${project}-${name}.png`,
    fullPage,
  });
}

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Mensagem pronta de um link wa.me (decodificada). */
export function waText(href: string | null): string {
  const url = new URL(href ?? "");
  return url.searchParams.get("text") ?? "";
}
