// Resultado padrão das Server Actions do painel: nunca lança para o cliente, devolve mensagem em português.
export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}
