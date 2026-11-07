// Regras do link da loja (spec §6.3): minúsculas, números e hífen; único; reservados e palavrões bloqueados;
// troca 1 vez a cada 30 dias; o slug antigo redireciona por 90 dias.
import {
  OLD_SLUG_REDIRECT_DAYS,
  PLATFORM_STORE_SLUGS,
  RESERVED_SLUGS,
  SLUG_CHANGE_COOLDOWN_DAYS,
} from "@capaki/domain";

export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 40;

/**
 * Lista básica de palavrões (pt-BR) bloqueados em qualquer parte do slug.
 * Comparação feita sem hífens, então "p-u-t-a" também é pego.
 */
const PROFANITY = [
  "porra",
  "caralho",
  "buceta",
  "boceta",
  "piroca",
  "puta",
  "putinha",
  "puteiro",
  "viado",
  "veado",
  "foder",
  "fodase",
  "foda",
  "fuder",
  "cuzao",
  "cuzinho",
  "arrombad",
  "merda",
  "bosta",
  "punheta",
  "xoxota",
  "xereca",
  "vagabunda",
  "vadia",
  "piranha",
  "corno",
  "babaca",
  "otario",
  "desgracad",
  "retardad",
  "macaco",
  "nazista",
  "hitler",
  "porno",
  "sexo",
  "putaria",
  "safad",
  "fuck",
  "shit",
  "bitch",
  "pussy",
  "dick",
];

/** Palavras curtas que só bloqueiam como segmento inteiro (evita falsos positivos como "cuca", "pica-pau"). */
const PROFANE_SEGMENTS = ["cu", "pau", "pica", "rola", "cacete", "pinto"];

export type SlugProblem =
  | "too_short"
  | "too_long"
  | "invalid_chars"
  | "hyphen_edges"
  | "double_hyphen"
  | "reserved"
  | "profanity";

export const SLUG_PROBLEM_MESSAGES: Record<SlugProblem, string> = {
  too_short: `Use pelo menos ${SLUG_MIN_LENGTH} caracteres.`,
  too_long: `Use no máximo ${SLUG_MAX_LENGTH} caracteres.`,
  invalid_chars: "Use só letras minúsculas sem acento, números e hífen.",
  hyphen_edges: "O link não pode começar nem terminar com hífen.",
  double_hyphen: "Não use dois hífens seguidos.",
  reserved: "Este link é reservado. Escolha outro.",
  profanity: "Este link não é permitido. Escolha outro.",
};

export function validateSlug(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN_LENGTH) return "too_short";
  if (slug.length > SLUG_MAX_LENGTH) return "too_long";
  if (!/^[a-z0-9-]+$/.test(slug)) return "invalid_chars";
  if (slug.startsWith("-") || slug.endsWith("-")) return "hyphen_edges";
  if (slug.includes("--")) return "double_hyphen";
  if (RESERVED_SLUGS.includes(slug) || PLATFORM_STORE_SLUGS.includes(slug))
    return "reserved";
  if (isProfane(slug)) return "profanity";
  return null;
}

function isProfane(slug: string): boolean {
  const joined = slug.replaceAll("-", "");
  if (PROFANITY.some((word) => joined.includes(word))) return true;
  const segments = slug.split("-");
  return segments.some((s) => PROFANE_SEGMENTS.includes(s));
}

/** Sugestão de link a partir do nome: "Ana Papelaria & Cia" → "ana-papelaria-cia". */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
}

/** Limpa o que a vendedora digita no campo do link (mantém hífen no fim enquanto digita). */
export function sanitizeSlugInput(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, SLUG_MAX_LENGTH);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Quando a vendedora poderá trocar o link de novo (null = pode agora). */
export function nextSlugChangeAt(
  slugChangedAt: Date | null,
  now: Date = new Date(),
): Date | null {
  if (!slugChangedAt) return null;
  const next = new Date(
    slugChangedAt.getTime() + SLUG_CHANGE_COOLDOWN_DAYS * DAY_MS,
  );
  return next > now ? next : null;
}

/** Até quando o link antigo continua redirecionando. */
export function oldSlugRedirectExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + OLD_SLUG_REDIRECT_DAYS * DAY_MS);
}
