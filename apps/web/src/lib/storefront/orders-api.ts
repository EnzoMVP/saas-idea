// Ponto ÚNICO onde a loja pública importa o módulo de pedidos.
// INTEGRAÇÃO: trocar `@/lib/orders/stubs` pelos módulos reais (`@/lib/orders/submit` e `@/lib/orders/tracking`)
// e ajustar `TrackedOrder` em `tracking.ts` (adaptador) se o formato real de getOrderByTrackingToken for outro.
import "server-only";

export {
  cancelOrderByCustomer,
  getOrderByTrackingToken,
  orderToCartItems,
  submitOrder,
  type TrackedOrder,
} from "@/lib/orders/stubs";
