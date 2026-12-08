import type { CreditEntryKind } from "@capaki/domain";

export const CREDIT_KIND_LABELS: Record<CreditEntryKind, string> = {
  purchase: "Compra",
  manual_adjustment: "Ajuste manual",
  reserve: "Reserva",
  release: "Liberação",
  consume: "Consumo",
  coupon_bonus: "Bônus de cupom",
  trial_credit: "Mês grátis",
  trial_expired: "Fim do mês grátis",
};

export const PAYMENT_STATUS_LABELS = {
  pending: "Pendente",
  approved: "Aprovado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
} as const;

export const STORE_STATUS_LABELS = {
  active: "Ativa",
  suspended: "Suspensa",
  closed: "Encerrada",
} as const;

export const ADMIN_ACTION_LABELS = {
  suspend: "Suspensão",
  reactivate: "Reativação",
} as const;
