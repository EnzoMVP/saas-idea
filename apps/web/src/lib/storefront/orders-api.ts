// Ponto ÚNICO onde a loja pública importa o módulo de pedidos.
import "server-only";

export {
  type CustomerOrderSummary,
  getCustomerOrderSummaries,
} from "@/lib/orders/customer-orders";
export { submitOrder } from "@/lib/orders/submit";
export {
  cancelOrderByCustomer,
  getOrderByTrackingToken,
  orderToCartItems,
  type TrackedOrder,
} from "@/lib/orders/tracking";
