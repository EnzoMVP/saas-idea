// Mercado Pago Checkout Pro via Orders API (pesquisa técnica §14). A plataforma nunca toca em dados
// de cartão: a vendedora é redirecionada para o checkout_url e o crédito só sai pelo webhook aprovado.
import "server-only";
import { formatBrl } from "@capaki/domain";
import type { PaymentRow, ProviderPaymentUpdate } from "@capaki/orders";
import {
  InvalidWebhookSignatureError,
  MercadoPagoConfig,
  Order,
  WebhookSignatureValidator,
} from "mercadopago";
import { APP_URL, BRAND_NAME } from "@/lib/brand";

export function mercadoPagoEnabled(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

function client(): Order {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado");
  return new Order(
    new MercadoPagoConfig({ accessToken, options: { timeout: 10_000 } }),
  );
}

const centsToDecimal = (cents: number) => (cents / 100).toFixed(2);

export function decimalToCents(
  value: string | undefined | null,
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export const PAYMENT_RETURN_PATH = "/painel/creditos";
export const WEBHOOK_PATH = "/api/webhooks/mercadopago";

/** Cria a order no Mercado Pago; devolve o id e a URL do checkout. */
export async function createCheckout(
  payment: PaymentRow,
): Promise<{ providerOrderId: string; checkoutUrl: string }> {
  const back = (result: string) =>
    `${APP_URL}${PAYMENT_RETURN_PATH}?pagamento=${result}&id=${payment.id}`;
  const title = `${payment.credits} créditos ${BRAND_NAME}`;
  const res = await client().create({
    body: {
      type: "online",
      processing_mode: "manual",
      external_reference: payment.id,
      total_amount: centsToDecimal(payment.amountCents),
      currency: "BRL",
      description: `${title} (${formatBrl(payment.amountCents)})`,
      items: [
        {
          title,
          unit_price: centsToDecimal(payment.amountCents),
          quantity: 1,
          external_code: payment.packKey,
        },
      ],
      config: {
        online: {
          callback_url: `${APP_URL}${WEBHOOK_PATH}`,
          success_url: back("sucesso"),
          pending_url: back("pendente"),
          failure_url: back("falha"),
          auto_return: "approved",
        },
        // Sem boleto (§5.4).
        payment_method: { not_allowed_types: ["ticket"] },
      },
    },
    requestOptions: { idempotencyKey: payment.id },
  });
  if (!res.id || !res.checkout_url)
    throw new Error("Mercado Pago não devolveu checkout_url");
  return { providerOrderId: res.id, checkoutUrl: res.checkout_url };
}

/** Valida o x-signature do webhook. `dataId` vem da query string, em minúsculas. */
export function validateWebhookSignature(input: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
}): { ok: true } | { ok: false; reason: string } {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret)
    return { ok: false, reason: "MERCADOPAGO_WEBHOOK_SECRET ausente" };
  try {
    WebhookSignatureValidator.validate({
      xSignature: input.xSignature,
      xRequestId: input.xRequestId,
      dataId: input.dataId?.toLowerCase() ?? null,
      secret,
      toleranceSeconds: 300,
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof InvalidWebhookSignatureError)
      return { ok: false, reason: err.reason };
    throw err;
  }
}

/** Status da order no Mercado Pago → nosso status de pagamento (null = ainda pendente). */
export function mapOrderStatus(
  status: string | undefined,
  detail: string | undefined,
): ProviderPaymentUpdate["status"] | null {
  switch (status) {
    case "processed":
      return detail === undefined || detail === "accomplished"
        ? "approved"
        : null;
    case "failed":
      return "rejected";
    case "canceled":
    case "cancelled":
    case "expired":
      return "cancelled";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return null;
  }
}

/** Consulta a order na API (nunca confia no corpo do webhook). */
export async function fetchProviderOrder(
  providerOrderId: string,
): Promise<ProviderPaymentUpdate | null> {
  const order = await client().get({ id: providerOrderId });
  const status = mapOrderStatus(order.status, order.status_detail);
  if (!status || !order.external_reference) return null;
  return {
    paymentId: order.external_reference,
    status,
    providerPaymentId: order.id ?? providerOrderId,
    paidAmountCents: decimalToCents(
      order.total_paid_amount ?? order.total_amount,
    ),
    raw: {
      id: order.id,
      status: order.status,
      status_detail: order.status_detail,
      total_amount: order.total_amount,
      total_paid_amount: order.total_paid_amount,
    },
  };
}
