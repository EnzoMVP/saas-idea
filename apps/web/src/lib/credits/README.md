Créditos (dono: agente "pedidos e créditos"). `ledger.ts` (server-only), sempre numa transação:
- `reserveCredits(tx, storeId, orderId, n)`, `releaseCredits(tx, storeId, orderId, n)`, `consumeCredits(tx, storeId, orderId, n)`
- `addPurchasedCredits(tx, storeId, paymentId, n)`
- `adjustCredits(storeId, delta, reason, actorUserId)` — usado pelo painel admin
- `getBalance(storeId) → { balance, reserved, available }`
Toda movimentação grava `credit_ledger` e atualiza `stores.credit_balance/credit_reserved` na mesma transação.
