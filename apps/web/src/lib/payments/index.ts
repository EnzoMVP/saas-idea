// Compra de créditos pela vendedora (§6.10).
import "server-only";
import {
  applyPaymentUpdate,
  createPendingPayment,
  getPayment,
  OrdersError,
  type PaymentUpdateResult,
  setPaymentPreference,
} from "@capaki/orders";
import {
  createCheckout,
  mercadoPagoEnabled,
  PAYMENT_RETURN_PATH,
} from "./mercadopago";

/** Sem token do Mercado Pago em desenvolvimento: o fluxo é testável com "simular pagamento aprovado". */
export function paymentSimulationEnabled(): boolean {
  return !mercadoPagoEnabled() && process.env.NODE_ENV !== "production";
}

/** Cria o pagamento pendente e devolve para onde levar a vendedora. */
export async function startPurchase(
  storeId: string,
  packKey: string,
  /** "Renovar automaticamente" marcado no checkout (§5.5). */
  autoRenewOptIn = false,
): Promise<{ paymentId: string; redirectUrl: string }> {
  if (!mercadoPagoEnabled() && !paymentSimulationEnabled())
    throw new OrdersError(
      "invalid_input",
      "Pagamentos indisponíveis no momento. Tente mais tarde.",
    );
  const payment = await createPendingPayment(storeId, packKey, autoRenewOptIn);
  if (!mercadoPagoEnabled())
    return {
      paymentId: payment.id,
      redirectUrl: `${PAYMENT_RETURN_PATH}?pagamento=simulado&id=${payment.id}`,
    };
  const { providerOrderId, checkoutUrl } = await createCheckout(payment);
  await setPaymentPreference(storeId, payment.id, providerOrderId);
  return { paymentId: payment.id, redirectUrl: checkoutUrl };
}

/** Só desenvolvimento: aprova o pagamento como se o webhook tivesse chegado. */
export async function simulateApprovedPayment(
  storeId: string,
  paymentId: string,
): Promise<PaymentUpdateResult> {
  if (!paymentSimulationEnabled())
    throw new OrdersError("invalid_input", "Simulação desativada.");
  const payment = await getPayment(storeId, paymentId);
  if (!payment) throw new OrdersError("not_found", "Pagamento não encontrado.");
  return applyPaymentUpdate({
    paymentId: payment.id,
    status: "approved",
    providerPaymentId: `simulado-${payment.id}`,
    paidAmountCents: payment.amountCents,
    raw: { simulated: true },
  });
}

export { getPayment };
