// "Meus pedidos" (spec §4.7): lista de pedidos guardada NO APARELHO da cliente, uma por loja.
// Sem login: cada registro guarda o token secreto do pedido, que é a credencial para ver o status.
// Funções puras (sem window/localStorage) para poderem ser testadas; o acesso ao navegador fica
// em my-orders-store.ts.

/** Mesmo formato aceito pelo módulo de pedidos (`findOrderRefByToken`): base64url, 16–64. */
export const TRACKING_TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** Teto por loja e por consulta ao servidor (o mais antigo sai primeiro). */
export const MAX_SAVED_ORDERS = 30;

export function isTrackingToken(v: unknown): v is string {
  return typeof v === "string" && TRACKING_TOKEN_RE.test(v);
}

/** Pedido lembrado no aparelho. Número, data e total são só para exibir enquanto o status carrega. */
export interface SavedOrder {
  token: string;
  number: number;
  /** ISO 8601. */
  submittedAt: string;
  totalCents: number;
  /** Quando entrou (ou foi visto por último) neste aparelho, em ms. */
  savedAt: number;
}

export interface SavedOrdersState {
  v: 1;
  orders: SavedOrder[];
}

export const emptySavedOrders = (): SavedOrdersState => ({ v: 1, orders: [] });

function validOrder(o: unknown): o is SavedOrder {
  if (!o || typeof o !== "object") return false;
  const x = o as Record<string, unknown>;
  return (
    isTrackingToken(x.token) &&
    Number.isSafeInteger(x.number) &&
    (x.number as number) > 0 &&
    typeof x.submittedAt === "string" &&
    !Number.isNaN(Date.parse(x.submittedAt)) &&
    Number.isSafeInteger(x.totalCents) &&
    (x.totalCents as number) >= 0 &&
    typeof x.savedAt === "number" &&
    Number.isFinite(x.savedAt)
  );
}

function sortNewestFirst(orders: SavedOrder[]): SavedOrder[] {
  return [...orders].sort(
    (a, b) =>
      Date.parse(b.submittedAt) - Date.parse(a.submittedAt) ||
      b.number - a.number,
  );
}

/** Lê o JSON salvo. Qualquer coisa estranha é descartada (registro a registro), nunca lança. */
export function parseSavedOrders(raw: string | null): SavedOrdersState {
  if (!raw) return emptySavedOrders();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptySavedOrders();
  }
  if (
    !data ||
    typeof data !== "object" ||
    (data as { v?: unknown }).v !== 1 ||
    !Array.isArray((data as { orders?: unknown }).orders)
  )
    return emptySavedOrders();
  const seen = new Set<string>();
  const orders: SavedOrder[] = [];
  for (const o of (data as { orders: unknown[] }).orders) {
    if (!validOrder(o) || seen.has(o.token)) continue;
    seen.add(o.token);
    orders.push({
      token: o.token,
      number: o.number,
      submittedAt: o.submittedAt,
      totalCents: o.totalCents,
      savedAt: o.savedAt,
    });
  }
  return { v: 1, orders: sortNewestFirst(orders).slice(0, MAX_SAVED_ORDERS) };
}

/** Acrescenta ou atualiza (mesmo token) um pedido. Mantém no máximo MAX_SAVED_ORDERS, mais novos primeiro. */
export function upsertSavedOrder(
  state: SavedOrdersState,
  order: Omit<SavedOrder, "savedAt">,
  now: number,
): SavedOrdersState {
  const next: SavedOrder = { ...order, savedAt: now };
  if (!validOrder(next)) return state;
  const rest = state.orders.filter((o) => o.token !== order.token);
  return {
    v: 1,
    orders: sortNewestFirst([next, ...rest]).slice(0, MAX_SAVED_ORDERS),
  };
}

export function removeSavedOrder(
  state: SavedOrdersState,
  token: string,
): SavedOrdersState {
  return { v: 1, orders: state.orders.filter((o) => o.token !== token) };
}

/**
 * Normaliza a lista de tokens que a loja manda ao servidor: só strings no formato do token,
 * sem repetição, no máximo MAX_SAVED_ORDERS. Usada dos dois lados (o servidor nunca confia no cliente).
 */
export function sanitizeTokens(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<string>();
  for (const t of input) {
    if (out.size >= MAX_SAVED_ORDERS) break;
    if (isTrackingToken(t)) out.add(t);
  }
  return [...out];
}

// ── Resposta do servidor ────────────────────────────────────────────────────

/** Situação do pedido como a lista mostra: em andamento, finalizado bem, finalizado mal, sumiu. */
export type SavedOrderTone = "active" | "done" | "ended" | "missing";

export function toneForStatus(status: string | null): SavedOrderTone {
  switch (status) {
    case null:
      return "missing";
    case "delivered":
      return "done";
    case "rejected":
    case "cancelled":
    case "expired":
      return "ended";
    default:
      return "active";
  }
}

// ── Salvar o link ───────────────────────────────────────────────────────────

/** Texto da mensagem que a cliente manda para si mesma (WhatsApp) para não perder o link. */
export function saveLinkMessage(o: {
  storeName: string;
  orderNumber: number;
  trackingUrl: string;
}): string {
  return `Meu pedido #${o.orderNumber} na ${o.storeName}. Acompanhe por este link (não compartilhe):\n${o.trackingUrl}`;
}

/** wa.me sem número: o WhatsApp abre a lista de conversas e a cliente escolhe "Você" (ou quem quiser). */
export function whatsappToSelfLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
