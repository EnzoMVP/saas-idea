// Extrato de créditos (contrato: ./README.md). Implementação em @capaki/orders, compartilhada
// com o worker (expiração devolve reservas) — toda movimentação trava a loja e grava o extrato.
import "server-only";

export {
  addPurchasedCredits,
  adjustCredits,
  type Balance,
  consumeCredits,
  getBalance,
  type LedgerMove,
  releaseCredits,
  reserveCredits,
} from "@capaki/orders";
