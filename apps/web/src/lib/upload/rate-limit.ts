// Limite simples por chave (IP) em memória: janela deslizante. Suficiente para um único processo na VPS;
// com mais instâncias, trocar por uma tabela no Postgres.

export class RateLimiter {
  #hits = new Map<string, number[]>();

  constructor(
    readonly limit: number,
    readonly windowMs: number,
  ) {}

  /** Registra uma tentativa; false = passou do limite. */
  hit(key: string, now = Date.now()): boolean {
    const since = now - this.windowMs;
    const list = (this.#hits.get(key) ?? []).filter((t) => t > since);
    if (list.length >= this.limit) {
      this.#hits.set(key, list);
      return false;
    }
    list.push(now);
    this.#hits.set(key, list);
    if (this.#hits.size > 10_000) this.#sweep(since);
    return true;
  }

  #sweep(since: number) {
    for (const [k, v] of this.#hits)
      if (!v.some((t) => t > since)) this.#hits.delete(k);
  }
}

/** IP da requisição atrás do Cloudflare / proxy reverso. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headers.get("x-real-ip") ??
    "local"
  );
}
