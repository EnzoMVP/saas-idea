export type OrdersErrorCode =
  | "not_found"
  | "invalid_transition"
  /** Pedido em espera: precisa de créditos antes de aprovar. */
  | "awaiting_credits"
  | "insufficient_credits"
  | "invalid_amount"
  | "reason_required"
  | "invalid_input"
  | "not_editable"
  | "item_unavailable";

/** Erro de regra de negócio (mensagem já em português, pode ir para a tela). */
export class OrdersError extends Error {
  constructor(
    readonly code: OrdersErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "OrdersError";
  }
}

export function isOrdersError(err: unknown): err is OrdersError {
  return err instanceof OrdersError;
}
