// Ajudante das páginas da loja: resolve o slug, redireciona slug antigo (308) mantendo o caminho e 404.
import "server-only";
import { notFound, permanentRedirect } from "next/navigation";
import { resolveStore, toPublicStore } from "./store";
import type { PublicStore } from "./types";

export type StorePageResult =
  | { kind: "active"; store: PublicStore }
  | { kind: "suspended"; name: string };

/** `suffix` = resto do caminho depois de /{slug} (com "/" inicial e query), para o redirecionamento. */
export async function loadStorePage(
  slug: string,
  suffix = "",
): Promise<StorePageResult> {
  const r = await resolveStore(slug);
  if (r.kind === "not_found") notFound();
  if (r.kind === "redirect") permanentRedirect(`/${r.slug}${suffix}`);
  if (r.kind === "suspended") return { kind: "suspended", name: r.store.name };
  return { kind: "active", store: await toPublicStore(r.store) };
}

/** Monta "?a=1&b=2" a partir dos searchParams da página (para preservar no redirecionamento). */
export function queryString(
  sp: Record<string, string | string[] | undefined>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string") q.set(k, v);
    else if (Array.isArray(v)) for (const x of v) q.append(k, x);
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function firstParam(v: string | string[] | undefined): string | null {
  return typeof v === "string" ? v : Array.isArray(v) ? (v[0] ?? null) : null;
}
