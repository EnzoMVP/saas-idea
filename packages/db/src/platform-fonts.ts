// Fontes padrão da plataforma (Google Fonts, licenças OFL/Apache) e download do TTF pelo nome da família.
// Usado pelo seed (`pnpm db:seed-fonts`) e pelo painel ("adicionar fonte do Google Fonts").
// Ver docs/ESPECIFICACAO.md §6.7.

import type { FONT_CATEGORIES } from "./schema/catalog";

export type FontCategory = (typeof FONT_CATEGORIES)[number];

export interface PlatformFontDef {
  /** Id público `platform:<slug>`; nunca mude o slug de uma fonte já usada em pedidos. */
  slug: string;
  family: string;
  category: FontCategory;
  /** Peso baixado do Google Fonts (uma única variante por fonte). */
  weight: number;
}

const f = (
  slug: string,
  family: string,
  category: FontCategory,
  weight = 400,
): PlatformFontDef => ({ slug, family, category, weight });

/** Lista curada (~40) com acentos e cedilha, agrupada como na loja. A ordem é a de exibição. */
export const PLATFORM_FONTS: readonly PlatformFontDef[] = [
  // Manuscritas
  f("great-vibes", "Great Vibes", "manuscritas"),
  f("dancing-script", "Dancing Script", "manuscritas", 500),
  f("pacifico", "Pacifico", "manuscritas"),
  f("satisfy", "Satisfy", "manuscritas"),
  f("allura", "Allura", "manuscritas"),
  f("alex-brush", "Alex Brush", "manuscritas"),
  f("kaushan-script", "Kaushan Script", "manuscritas"),
  f("cookie", "Cookie", "manuscritas"),
  f("caveat", "Caveat", "manuscritas", 500),
  // Delicadas
  f("sacramento", "Sacramento", "delicadas"),
  f("parisienne", "Parisienne", "delicadas"),
  f("pinyon-script", "Pinyon Script", "delicadas"),
  f("tangerine", "Tangerine", "delicadas", 700),
  f("quicksand", "Quicksand", "delicadas", 500),
  f("comfortaa", "Comfortaa", "delicadas", 500),
  f("josefin-sans", "Josefin Sans", "delicadas"),
  f("shadows-into-light", "Shadows Into Light", "delicadas"),
  // Divertidas
  f("fredoka", "Fredoka", "divertidas", 500),
  f("baloo-2", "Baloo 2", "divertidas", 600),
  f("amatic-sc", "Amatic SC", "divertidas", 700),
  f("chewy", "Chewy", "divertidas"),
  f("lobster", "Lobster", "divertidas"),
  f("gloria-hallelujah", "Gloria Hallelujah", "divertidas"),
  f("indie-flower", "Indie Flower", "divertidas"),
  f("patrick-hand", "Patrick Hand", "divertidas"),
  f("mali", "Mali", "divertidas", 500),
  f("itim", "Itim", "divertidas"),
  // Elegantes
  f("playfair-display", "Playfair Display", "elegantes", 500),
  f("cormorant", "Cormorant", "elegantes", 600),
  f("lora", "Lora", "elegantes", 500),
  f("cinzel", "Cinzel", "elegantes", 500),
  f("dm-serif-display", "DM Serif Display", "elegantes"),
  f("abril-fatface", "Abril Fatface", "elegantes"),
  f("marcellus", "Marcellus", "elegantes"),
  // Modernas
  f("poppins", "Poppins", "modernas", 500),
  f("montserrat", "Montserrat", "modernas", 500),
  f("nunito", "Nunito", "modernas", 600),
  f("raleway", "Raleway", "modernas", 500),
  f("bebas-neue", "Bebas Neue", "modernas"),
  f("righteous", "Righteous", "modernas"),
  f("dm-sans", "DM Sans", "modernas", 500),
];

/** Id público de uma fonte da plataforma. */
export function platformFontId(slug: string): string {
  return `platform:${slug}`;
}

/** Nome de família aceito pela API do Google Fonts (letras, números, espaços). */
export function normalizeGoogleFamily(name: string): string | null {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean || clean.length > 60 || !/^[\p{L}\p{N} ]+$/u.test(clean))
    return null;
  return clean;
}

export class GoogleFontNotFoundError extends Error {
  constructor(family: string) {
    super(`Fonte "${family}" não encontrada no Google Fonts`);
    this.name = "GoogleFontNotFoundError";
  }
}

// Com um user agent antigo a API CSS devolve UM arquivo .ttf completo (sem subsets por unicode-range),
// que é o que o PDFKit e o fontkit precisam.
const LEGACY_UA = "Mozilla/4.0";

/** URL do .ttf de uma família/peso no Google Fonts (lança GoogleFontNotFoundError se não existir). */
export async function googleFontTtfUrl(
  family: string,
  weight = 400,
): Promise<string> {
  const query = (w: number | null) =>
    `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replaceAll("%20", "+")}${w ? `:wght@${w}` : ""}`;
  // Fontes de peso único não aceitam `:wght@N`; tenta sem o eixo.
  for (const w of weight === 400 ? [null] : [weight, null]) {
    const res = await fetch(query(w), {
      headers: { "user-agent": LEGACY_UA },
    });
    if (!res.ok) continue;
    const css = await res.text();
    const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+?\.ttf)\)/.exec(
      css,
    )?.[1];
    if (url) return url;
  }
  throw new GoogleFontNotFoundError(family);
}

/** Baixa o .ttf de uma família do Google Fonts. */
export async function fetchGoogleFontTtf(
  family: string,
  weight = 400,
): Promise<Uint8Array> {
  const url = await googleFontTtfUrl(family, weight);
  const res = await fetch(url);
  if (!res.ok)
    throw new Error(`Falha ao baixar a fonte "${family}" (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
