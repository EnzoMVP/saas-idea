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
  | "item_unavailable"
  /** Criar loja sem pacote pago (§5.4.1). */
  | "payment_required"
  /** A usuária já tem loja. */
  | "store_exists"
  /** Cupom de criadora inexistente, desativado ou fora da primeira compra (§5.4.2). */
  | "invalid_coupon"
  /** Plano sem cartão cadastrado (§5.5). */
  | "card_required"
  /** Já há uma cobrança do plano em andamento. */
  | "charge_in_progress";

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
