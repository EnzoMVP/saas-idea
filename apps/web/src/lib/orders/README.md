Módulo de pedidos (dono: agente "pedidos e créditos").

Funções exportadas esperadas pelos outros módulos:
- `submitOrder(input: SubmitOrderInput, ctx: { ip: string }): Promise<SubmitOrderResult>` em `submit.ts` (server-only)
- `getOrderByTrackingToken(token)` e `cancelOrderByCustomer(token)` em `tracking.ts` (server-only)
- `orderToCartItems(order)` em `tracking.ts` — para o botão "Cancelar e corrigir" reabrir o rascunho
