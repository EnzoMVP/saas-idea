// Ids públicos de fonte (gravados em TextBox.fontId) e URLs dos arquivos. Puro: roda no servidor e no navegador.
//   - plataforma: "platform:<slug>"  → GET /api/fonts/platform:<slug>
//   - loja:       "<uuid>"           → GET /api/fonts/<uuid>?loja=<storeId>

export const PLATFORM_PREFIX = "platform:";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type ParsedFontId =
  | { kind: "platform"; slug: string }
  | { kind: "store"; id: string };

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function platformFontId(slug: string): string {
  return `${PLATFORM_PREFIX}${slug}`;
}

/** Interpreta um fontId; null se o formato for inválido. */
export function parseFontId(id: string): ParsedFontId | null {
  if (id.startsWith(PLATFORM_PREFIX)) {
    const slug = id.slice(PLATFORM_PREFIX.length);
    return SLUG_RE.test(slug) ? { kind: "platform", slug } : null;
  }
  return isUuid(id) ? { kind: "store", id: id.toLowerCase() } : null;
}

/**
 * URL do arquivo da fonte. `version` muda quando o arquivo muda (o arquivo é servido com cache imutável).
 * Fontes da loja precisam do `storeId` (o arquivo só é servido no escopo da loja dona).
 */
export function fontFileUrl(
  fontId: string,
  opts: { storeId?: string | null; version?: string } = {},
): string {
  const params = new URLSearchParams();
  const parsed = parseFontId(fontId);
  if (parsed?.kind === "store" && opts.storeId)
    params.set("loja", opts.storeId);
  if (opts.version) params.set("v", opts.version);
  const qs = params.toString();
  return `/api/fonts/${encodeURIComponent(fontId)}${qs ? `?${qs}` : ""}`;
}
