// Status do pedido como a CLIENTE vê. Nada sobre créditos aparece para ela (spec §5.1):
// "aguardando créditos" e "aguardando aprovação" são o mesmo passo do ponto de vista da cliente.
import { ORDER_STATUS_LABELS, type OrderStatus } from "@capaki/domain";

export const CUSTOMER_STATUS_LABELS: Record<OrderStatus, string> = {
  ...ORDER_STATUS_LABELS,
  awaiting_credits: ORDER_STATUS_LABELS.awaiting_approval,
};

export const CUSTOMER_STATUS_HINTS: Record<OrderStatus, string> = {
  awaiting_credits:
    "A vendedora vai conferir seu pedido e combinar o pagamento e a entrega com você pelo WhatsApp.",
  awaiting_approval:
    "A vendedora vai conferir seu pedido e combinar o pagamento e a entrega com você pelo WhatsApp.",
  approved: "Pedido confirmado pela vendedora. Logo ele entra em produção.",
  in_production: "Seu pedido está sendo produzido.",
  delivered: "Pedido entregue. Aproveite!",
  rejected:
    "A vendedora não pôde aceitar este pedido. Fale com ela pelo WhatsApp.",
  cancelled: "Este pedido foi cancelado.",
  expired: "Este pedido expirou sem confirmação da vendedora.",
};

/** Cliente pode cancelar e corrigir enquanto a vendedora não aprovou (spec §4.7). */
export function customerCanCancel(status: OrderStatus): boolean {
  return status === "awaiting_approval" || status === "awaiting_credits";
}

export const TIMELINE_STEPS = [
  { key: "sent", label: "Pedido enviado" },
  { key: "awaiting_approval", label: ORDER_STATUS_LABELS.awaiting_approval },
  { key: "approved", label: ORDER_STATUS_LABELS.approved },
  { key: "in_production", label: ORDER_STATUS_LABELS.in_production },
  { key: "delivered", label: ORDER_STATUS_LABELS.delivered },
] as const;

export type TimelineStepKey = (typeof TIMELINE_STEPS)[number]["key"];

export interface TimelineStep {
  key: TimelineStepKey;
  label: string;
  state: "done" | "current" | "upcoming";
}

const STEP_INDEX: Partial<Record<OrderStatus, number>> = {
  awaiting_credits: 1,
  awaiting_approval: 1,
  approved: 2,
  in_production: 3,
  delivered: 4,
};

/** Linha do tempo da página de acompanhamento. Status finais negativos param no passo 1. */
export function timelineFor(status: OrderStatus): {
  steps: TimelineStep[];
  ended: boolean;
} {
  const idx = STEP_INDEX[status];
  const ended = idx === undefined;
  const current = idx ?? 1;
  return {
    ended,
    steps: TIMELINE_STEPS.map((s, i) => ({
      key: s.key,
      label: s.label,
      state:
        i < current || (i === current && status === "delivered")
          ? "done"
          : i === current && !ended
            ? "current"
            : "upcoming",
    })),
  };
}
