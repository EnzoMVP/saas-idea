// Máquina de estados do pedido. Ver docs/ESPECIFICACAO.md §5.2 e §4.7.

import type { OrderStatus } from "./index";

/** Quem dispara a mudança de status. */
export type OrderActor = "customer" | "seller" | "system";

/** Pedidos ainda não aprovados (contam para os limites de antispam e expiram em 7 dias). */
export const PENDING_STATUSES = [
  "awaiting_credits",
  "awaiting_approval",
] as const satisfies readonly OrderStatus[];

/** Estados finais: nada mais acontece com o pedido. */
export const TERMINAL_STATUSES = [
  "delivered",
  "rejected",
  "cancelled",
  "expired",
] as const satisfies readonly OrderStatus[];

/** Estados em que o arquivo de impressão existe (ou pode ser gerado). */
export const PRINTABLE_STATUSES = [
  "approved",
  "in_production",
  "delivered",
] as const satisfies readonly OrderStatus[];

export function isPendingStatus(status: OrderStatus): boolean {
  return (PENDING_STATUSES as readonly OrderStatus[]).includes(status);
}

export function isTerminalStatus(status: OrderStatus): boolean {
  return (TERMINAL_STATUSES as readonly OrderStatus[]).includes(status);
}

export function isPrintableStatus(status: OrderStatus): boolean {
  return (PRINTABLE_STATUSES as readonly OrderStatus[]).includes(status);
}

/** Transições permitidas: de → para → quem pode. */
const TRANSITIONS: Partial<
  Record<OrderStatus, Partial<Record<OrderStatus, readonly OrderActor[]>>>
> = {
  awaiting_credits: {
    // Recarga (ou créditos liberados): reserva por ordem de chegada.
    awaiting_approval: ["system"],
    rejected: ["seller"],
    cancelled: ["customer"],
    expired: ["system"],
  },
  awaiting_approval: {
    approved: ["seller"],
    rejected: ["seller"],
    cancelled: ["customer"],
    expired: ["system"],
  },
  approved: {
    in_production: ["seller"],
    delivered: ["seller"],
  },
  in_production: {
    delivered: ["seller"],
  },
};

/**
 * A mudança `from → to` é permitida? Sem `actor`, responde se existe alguma forma de fazê-la.
 * Exemplos: a cliente só cancela enquanto pendente; só a vendedora aprova; só o sistema expira.
 */
export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  actor?: OrderActor,
): boolean {
  const actors = TRANSITIONS[from]?.[to];
  if (!actors) return false;
  return actor === undefined || actors.includes(actor);
}

/** Próximos estados possíveis a partir de `from` (para montar botões). */
export function nextStatuses(
  from: OrderStatus,
  actor?: OrderActor,
): OrderStatus[] {
  const map = TRANSITIONS[from] ?? {};
  return (Object.keys(map) as OrderStatus[]).filter((to) =>
    canTransition(from, to, actor),
  );
}

/** A cliente pode "Cancelar e corrigir" pela página de acompanhamento. */
export function customerCanCancel(status: OrderStatus): boolean {
  return canTransition(status, "cancelled", "customer");
}

/** Abas da lista de pedidos no painel (§6.8). */
export const ORDER_TABS = [
  { key: "novos", label: "Novos", statuses: ["awaiting_approval"] },
  { key: "em-espera", label: "Em espera", statuses: ["awaiting_credits"] },
  { key: "aprovados", label: "Aprovados", statuses: ["approved"] },
  { key: "em-producao", label: "Em produção", statuses: ["in_production"] },
  { key: "entregues", label: "Entregues", statuses: ["delivered"] },
  {
    key: "encerrados",
    label: "Encerrados",
    statuses: ["rejected", "cancelled", "expired"],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  statuses: readonly OrderStatus[];
}[];

export type OrderTabKey = (typeof ORDER_TABS)[number]["key"];

export function orderTabFor(status: OrderStatus): OrderTabKey {
  const tab = ORDER_TABS.find((t) =>
    (t.statuses as readonly OrderStatus[]).includes(status),
  );
  if (!tab) throw new Error(`status sem aba: ${status}`);
  return tab.key;
}

export function isOrderTabKey(value: unknown): value is OrderTabKey {
  return ORDER_TABS.some((t) => t.key === value);
}

/** Texto para a cliente na página de acompanhamento. */
export const CUSTOMER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_credits: "Recebido, aguardando a vendedora",
  awaiting_approval: "Recebido, aguardando a vendedora",
  approved: "Aprovado",
  in_production: "Em produção",
  delivered: "Entregue",
  rejected: "Recusado pela vendedora",
  cancelled: "Cancelado",
  expired: "Expirado",
};
