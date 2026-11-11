// URLs públicas de imagens derivadas (web, miniatura, foto de perfil, banner, fotos de produto/opção...).
// Servidas por GET /m/{key} com cache longo (Cloudflare guarda na borda). Originais, PDFs e fontes
// NUNCA passam por aqui (a rota devolve 404). Funciona no servidor e no cliente.

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const IMG = "(?:webp|jpg|jpeg|png)";

type CachePolicy =
  /** Conteúdo nunca muda para a mesma chave (id novo a cada arquivo). */
  | "immutable"
  /** Chave reaproveitada ao trocar o arquivo (avatar, foto de produto): imutável só com ?v=. */
  | "versioned"
  /** Dado de cliente (LGPD): sem cache compartilhado, porque é apagado na entrega. */
  | "private";

const RULES: { re: RegExp; policy: CachePolicy }[] = [
  {
    re: new RegExp(`^stores/${UUID}/arts/${UUID}/(?:web|thumb)\\.webp$`),
    policy: "immutable",
  },
  {
    // Refeita na mesma chave quando a vendedora edita o item: versão = updatedAt do item.
    re: new RegExp(`^stores/${UUID}/order-thumbs/${UUID}\\.webp$`),
    policy: "versioned",
  },
  {
    re: new RegExp(`^stores/${UUID}/materials/${UUID}\\.${IMG}$`),
    policy: "immutable",
  },
  {
    re: new RegExp(`^stores/${UUID}/profile/(?:avatar|banner)\\.${IMG}$`),
    policy: "versioned",
  },
  {
    re: new RegExp(`^stores/${UUID}/products/${UUID}\\.${IMG}$`),
    policy: "versioned",
  },
  {
    re: new RegExp(
      `^stores/${UUID}/options/${UUID}/(?:photo|spread|pattern)\\.${IMG}$`,
    ),
    policy: "versioned",
  },
  {
    re: new RegExp(`^stores/${UUID}/customer-uploads/${UUID}/web\\.webp$`),
    policy: "private",
  },
];

/** Política de cache da chave, ou null se a chave não pode ser servida publicamente. */
export function mediaPolicy(key: string): CachePolicy | null {
  if (key.includes("..") || key.includes("//")) return null;
  return RULES.find((r) => r.re.test(key))?.policy ?? null;
}

/** Cabeçalho Cache-Control para a resposta da rota /m. */
export function mediaCacheControl(
  policy: CachePolicy,
  hasVersion: boolean,
): string {
  if (policy === "private") return "private, max-age=3600";
  if (policy === "immutable" || hasVersion)
    return "public, max-age=31536000, immutable";
  return "public, max-age=300, stale-while-revalidate=86400";
}

export const MEDIA_CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

/**
 * URL pública de uma imagem derivada. `version` (ex.: `updatedAt`) é obrigatório na prática para
 * chaves reaproveitadas (avatar, banner, foto de produto/opção) — sem ele, o cache é curto.
 * Devolve null para chave vazia.
 */
export function mediaUrl(
  key: string | null | undefined,
  version?: string | number | Date | null,
): string | null {
  if (!key) return null;
  const base = process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "";
  const v =
    version instanceof Date
      ? version.getTime().toString(36)
      : version != null
        ? String(version)
        : null;
  return `${base}/m/${key}${v ? `?v=${encodeURIComponent(v)}` : ""}`;
}
