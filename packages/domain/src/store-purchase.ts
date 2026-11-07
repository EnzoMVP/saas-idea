// Loja só depois do pacote pago (spec §5.4.1). A vendedora compra o primeiro pacote antes de existir a loja:
// o pagamento fica com a usuária (sem loja) e, ao criar a loja, todos os pagamentos dela sem loja passam
// para a loja nova; os aprovados viram lançamentos `purchase` no extrato nessa mesma transação.

/** Status de um pagamento (espelho de `payments.status`). */
export type PurchaseStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "refunded";

/** Pagamento da usuária ainda sem loja (o que importa para liberar a criação). */
export interface UnclaimedPurchase {
  status: PurchaseStatus;
  credits: number;
  createdAt: Date;
}

/**
 * Onde a vendedora sem loja está no fluxo de compra:
 * - `ready`: há pagamento aprovado ainda não usado → pode criar a loja (`credits` = soma que entra).
 * - `pending`: nenhum aprovado, mas o mais recente está aguardando o Mercado Pago.
 * - `failed`: nenhum aprovado e o mais recente foi recusado/cancelado → escolher o pacote de novo.
 * - `none`: nunca comprou → escolher o pacote.
 */
export type StoreCreationGate =
  | { state: "ready"; credits: number; pendingCount: number }
  | { state: "pending" }
  | { state: "failed" }
  | { state: "none" };

/** Pagamento que, aprovado, dá direito a criar a loja (estornado não conta). */
export function purchaseUnlocksStore(status: PurchaseStatus): boolean {
  return status === "approved";
}

export function storeCreationGate(
  purchases: ReadonlyArray<UnclaimedPurchase>,
): StoreCreationGate {
  const approved = purchases.filter((p) => purchaseUnlocksStore(p.status));
  const pendingCount = purchases.filter((p) => p.status === "pending").length;
  if (approved.length > 0)
    return {
      state: "ready",
      credits: approved.reduce((sum, p) => sum + p.credits, 0),
      pendingCount,
    };
  const latest = [...purchases].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  )[0];
  if (!latest) return { state: "none" };
  if (pendingCount > 0) return { state: "pending" };
  return { state: latest.status === "refunded" ? "none" : "failed" };
}

export function canCreateStore(
  purchases: ReadonlyArray<UnclaimedPurchase>,
): boolean {
  return storeCreationGate(purchases).state === "ready";
}
