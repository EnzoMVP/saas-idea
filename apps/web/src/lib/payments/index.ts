// Compra de créditos pela vendedora (§6.10).
import "server-only";
import {
  applyPaymentUpdate,
  createPendingPayment,
  createUserPendingPayment,
  getPayment,
  getUnclaimedPayment,
  OrdersError,
  type PaymentRow,
  type PaymentUpdateResult,
  setPaymentPreference,
  setUserPaymentPreference,
} from "@capaki/orders";
import {
  createCheckout,
  mercadoPagoEnabled,
  paymentReturnPath,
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
  assertPaymentsAvailable();
  const payment = await createPendingPayment(storeId, packKey, autoRenewOptIn);
  return checkout(payment, (orderId) =>
    setPaymentPreference(storeId, payment.id, orderId),
  );
}

/**
 * Primeira compra, antes de existir a loja (§5.4.1): o pagamento fica com a usuária e os créditos
 * entram quando ela criar a loja.
 */
export async function startFirstPurchase(
  userId: string,
  packKey: string,
  autoRenewOptIn: boolean,
  /** Cupom de criadora (§5.4.2); vazio = sem cupom. Inválido → OrdersError `invalid_coupon`. */
  coupon: string | null = null,
): Promise<{ paymentId: string; redirectUrl: string }> {
  assertPaymentsAvailable();
  const payment = await createUserPendingPayment(
    userId,
    packKey,
    autoRenewOptIn,
    coupon,
  );
  return checkout(payment, (orderId) =>
    setUserPaymentPreference(userId, payment.id, orderId),
  );
}

function assertPaymentsAvailable(): void {
  if (!mercadoPagoEnabled() && !paymentSimulationEnabled())
    throw new OrdersError(
      "invalid_input",
      "Pagamentos indisponíveis no momento. Tente mais tarde.",
    );
}

async function checkout(
  payment: PaymentRow,
  savePreference: (providerOrderId: string) => Promise<void>,
): Promise<{ paymentId: string; redirectUrl: string }> {
  if (!mercadoPagoEnabled())
    return {
      paymentId: payment.id,
      redirectUrl: `${paymentReturnPath(payment)}?pagamento=simulado&id=${payment.id}`,
    };
  const { providerOrderId, checkoutUrl } = await createCheckout(payment);
  await savePreference(providerOrderId);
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

/** Só desenvolvimento: aprova a primeira compra (sem loja) como se o webhook tivesse chegado. */
export async function simulateApprovedFirstPurchase(
  userId: string,
  paymentId: string,
): Promise<PaymentUpdateResult> {
  if (!paymentSimulationEnabled())
    throw new OrdersError("invalid_input", "Simulação desativada.");
  const payment = await getUnclaimedPayment(userId, paymentId);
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
