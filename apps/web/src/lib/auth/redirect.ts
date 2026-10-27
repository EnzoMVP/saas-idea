// Destino depois do login (?voltar=/painel/pedidos). Só caminhos internos, para não virar open redirect.

export const DEFAULT_AFTER_LOGIN = "/painel";

export function safeNextPath(
  raw: string | string[] | null | undefined,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return DEFAULT_AFTER_LOGIN;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return DEFAULT_AFTER_LOGIN;
  if (/^\/(entrar|cadastro|recuperar-senha)(\/|\?|$)/.test(value))
    return DEFAULT_AFTER_LOGIN;
  return value;
}

/** "/entrar?voltar=..." preservando o destino. */
export function withNext(path: string, next: string): string {
  return next === DEFAULT_AFTER_LOGIN
    ? path
    : `${path}?voltar=${encodeURIComponent(next)}`;
}
