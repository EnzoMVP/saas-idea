// Busca da loja pública: normalização dos termos (sem acento, minúsculas, plural simples).
// Puro (sem servidor), para os testes e para o SQL usar os mesmos termos.

/** Máximo de termos considerados (o resto é ignorado). */
export const MAX_SEARCH_TOKENS = 6;
/** Tamanho máximo da busca aceita. */
export const MAX_SEARCH_LENGTH = 80;

/** Minúsculas, sem acento; tudo que não é letra/dígito vira espaço. */
export function normalizeSearchText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Radical simples do português, para achar variações por trecho: tira plural ("flores" → "flor"),
 * diminutivo ("ursinho" → "urs", "florzinha" → "flor") e a vogal final ("urso" → "urs", que acha
 * "Ursinhos"). Palavras curtas (até 3 letras) ficam como estão.
 */
function stem(word: string): string {
  let t = word;
  if (t.length > 4 && /[rzl]es$/.test(t)) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith("s")) t = t.slice(0, -1);
  const dim = t.replace(/z?inh[oa]$/, "");
  if (dim !== t && dim.length >= 3) return dim;
  if (t.length > 3 && /[aeo]$/.test(t)) t = t.slice(0, -1);
  return t;
}

/**
 * "Agenda Minimalista" → ["agend", "minimalist"]. Cada termo precisa aparecer (como trecho) no texto
 * pesquisado; termos de 1 letra são ignorados. Só [a-z0-9]: seguro para LIKE sem escapar.
 */
export function searchTokens(q: string | null | undefined): string[] {
  if (!q) return [];
  const words = normalizeSearchText(q.slice(0, MAX_SEARCH_LENGTH))
    .split(" ")
    .filter((w) => w.length >= 2)
    .map(stem);
  return [...new Set(words)].slice(0, MAX_SEARCH_TOKENS);
}

/** Texto da busca para mostrar/repassar (aparado e limitado), ou null se vazio. */
export function cleanSearchQuery(q: string | null | undefined): string | null {
  const t = q?.trim().slice(0, MAX_SEARCH_LENGTH) ?? "";
  return searchTokens(t).length > 0 ? t : null;
}
