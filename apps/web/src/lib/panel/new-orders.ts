// Aviso de pedidos novos no Início (§6.9): textos e regras puras (sem I/O).

const TZ = "America/Sao_Paulo";

/** Quantos pedidos o aviso lista; o resto fica no "Ver todos". */
export const NEW_ORDERS_NOTICE_LIMIT = 5;

/** "1 pedido novo desde sua última visita" / "3 pedidos novos desde sua última visita". */
export function newOrdersHeadline(count: number): string {
  return count === 1
    ? "1 pedido novo desde sua última visita"
    : `${count} pedidos novos desde sua última visita`;
}

function dayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Quando o pedido chegou, no fuso de Brasília: "hoje, 14:32", "ontem, 09:05" ou "02/11, 18:40". */
export function formatOrderMoment(at: Date, now: Date): string {
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
  const day = dayKey(at);
  if (day === dayKey(now)) return `hoje, ${time}`;
  if (day === dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000)))
    return `ontem, ${time}`;
  const date = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
  }).format(at);
  return `${date}, ${time}`;
}

/**
 * Até onde marcar os pedidos como vistos. Usa o momento em que a tela foi montada (o que ela de fato viu),
 * nunca no futuro e nunca voltando atrás. Entrada inválida = agora.
 */
export function nextOrdersSeenAt(
  current: Date,
  seenAtIso: string | null | undefined,
  now: Date,
): Date {
  const parsed = seenAtIso ? new Date(seenAtIso) : now;
  const seen = Number.isNaN(parsed.getTime()) || parsed > now ? now : parsed;
  return seen > current ? seen : current;
}
