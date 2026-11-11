// Cobrança recorrente da renovação automática no Mercado Pago (pesquisa técnica §14.1):
// "Pagamentos automáticos" — cliente + perfil de pagamento (cartão tokenizado no navegador) e
// cobranças iniciadas pela plataforma (MIT) pela Orders API, sem CVV. A plataforma nunca vê o cartão:
// só recebe o token de uso único do MercadoPago.js e guarda os ids do cliente e do perfil.
//
// Sem MERCADOPAGO_ACCESS_TOKEN (desenvolvimento) tudo é simulado: cartão "•••• 4242" e cobrança aprovada.

import type { ProviderPaymentUpdate } from "../payments";

const API = "https://api.mercadopago.com";

export function recurringProviderEnabled(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

/** Simulação só fora de produção e sem token. */
export function recurringSimulationEnabled(): boolean {
  return !recurringProviderEnabled() && process.env.NODE_ENV !== "production";
}

const centsToDecimal = (cents: number) => (cents / 100).toFixed(2);

export function decimalToCents(
  value: string | number | undefined | null,
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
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

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

async function call<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<T> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado");
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "X-Idempotency-Key": idempotencyKey } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => null)) as unknown;
  if (!res.ok)
    throw new ProviderError(
      `Mercado Pago ${method} ${path}: HTTP ${res.status}`,
      res.status,
      json,
    );
  return json as T;
}

export interface SavedCard {
  providerCustomerId: string;
  providerPaymentProfileId: string;
  cardBrand: string;
  cardLast4: string;
}

export interface CardTokenInput {
  /** Token de uso único criado pelo MercadoPago.js no navegador. */
  token: string;
  /** Bandeira (payment_method_id: visa, master, elo...). */
  paymentMethodId: string;
  /** credit_card | debit_card | prepaid_card. */
  paymentTypeId: string;
  last4: string;
}

/**
 * Cadastra o cartão para cobranças futuras: reaproveita o cliente da vendedora (por e-mail) ou cria,
 * e cria um perfil de pagamento novo com o cartão. `ownerKey` = id da loja, ou `user-{id}` na primeira
 * assinatura (ainda sem loja); a chave de idempotência = dono + token.
 */
export async function registerCard(input: {
  ownerKey: string;
  email: string;
  existingCustomerId: string | null;
  card: CardTokenInput;
  statementDescriptor: string;
}): Promise<SavedCard> {
  if (recurringSimulationEnabled())
    return {
      providerCustomerId: `simulado-${input.ownerKey}`,
      providerPaymentProfileId: `simulado-${input.card.token}`,
      cardBrand: input.card.paymentMethodId,
      cardLast4: input.card.last4,
    };
  let customerId = input.existingCustomerId;
  if (!customerId) {
    const found = await call<{ results?: { id: string }[] }>(
      "GET",
      `/v1/customers/search?email=${encodeURIComponent(input.email)}`,
    );
    customerId = found.results?.[0]?.id ?? null;
  }
  if (!customerId) {
    const created = await call<{ id: string }>(
      "POST",
      "/v1/customers",
      { email: input.email, description: input.ownerKey },
      `customer-${input.ownerKey}`,
    );
    customerId = created.id;
  }
  const profile = await call<{ id: string; status?: string }>(
    "POST",
    `/v1/customers/${customerId}/payment-profiles`,
    {
      description: "Plano mensal de créditos",
      statement_descriptor: input.statementDescriptor.slice(0, 22),
      payment_methods: [
        {
          id: input.card.paymentMethodId,
          type: input.card.paymentTypeId,
          token: input.card.token,
          default_method: true,
        },
      ],
    },
    `profile-${input.ownerKey}-${input.card.token}`,
  );
  return {
    providerCustomerId: customerId,
    providerPaymentProfileId: profile.id,
    cardBrand: input.card.paymentMethodId,
    cardLast4: input.card.last4,
  };
}

/** Remove o perfil de pagamento (cartão) no provedor. Falha não impede desligar localmente. */
export async function removeCard(card: {
  providerCustomerId: string;
  providerPaymentProfileId: string;
}): Promise<void> {
  if (!recurringProviderEnabled()) return;
  await call(
    "DELETE",
    `/v1/customers/${card.providerCustomerId}/payment-profiles/${card.providerPaymentProfileId}`,
  );
}

interface ProviderOrder {
  id?: string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
}

function toUpdate(
  order: ProviderOrder,
  fallbackId: string,
): ProviderPaymentUpdate | null {
  const status = mapOrderStatus(order.status, order.status_detail);
  if (!status || !order.external_reference) return null;
  return {
    paymentId: order.external_reference,
    status,
    providerPaymentId: order.id ?? fallbackId,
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

export interface RecurringChargeResult {
  providerOrderId: string;
  /** Status já conhecido na resposta (síncrono) ou null (assíncrono: chega pelo webhook). */
  update: ProviderPaymentUpdate | null;
}

/**
 * Cobra o plano no cartão salvo. `payment.id` é o external_reference E a chave de idempotência: repetir a
 * chamada (timeout, worker reiniciado) nunca cria outra cobrança.
 * - `initiator: "merchant"`: mensalidade no vencimento, sem a vendedora presente (MIT);
 * - `initiator: "customer"`: ela está na tela (primeira assinatura, troca para plano maior, reativação).
 */
export async function chargeSavedCard(input: {
  payment: { id: string; amountCents: number; credits: number };
  card: { providerCustomerId: string; providerPaymentProfileId: string };
  firstPayment: boolean;
  initiator?: "merchant" | "customer";
}): Promise<RecurringChargeResult> {
  const { payment, card } = input;
  if (recurringSimulationEnabled())
    return {
      providerOrderId: `simulado-${payment.id}`,
      update: {
        paymentId: payment.id,
        status: "approved",
        providerPaymentId: `simulado-${payment.id}`,
        paidAmountCents: payment.amountCents,
        raw: { simulated: true },
      },
    };
  const amount = centsToDecimal(payment.amountCents);
  const order = await call<ProviderOrder>(
    "POST",
    "/v1/orders",
    {
      type: "online",
      processing_mode: "automatic_async",
      external_reference: payment.id,
      total_amount: amount,
      description: `Plano mensal: ${payment.credits} créditos`,
      payer: { customer_id: card.providerCustomerId },
      transactions: {
        payments: [
          {
            amount,
            automatic_payments: {
              payment_profile_id: card.providerPaymentProfileId,
            },
            stored_credential: {
              payment_initiator: input.initiator ?? "merchant",
              reason: "recurring",
              first_payment: input.firstPayment,
            },
          },
        ],
      },
    },
    payment.id,
  );
  if (!order.id) throw new Error("Mercado Pago não devolveu o id da order");
  return { providerOrderId: order.id, update: toUpdate(order, order.id) };
}

/** Consulta uma order (conciliação quando o webhook não chegou). */
export async function fetchRecurringOrder(
  providerOrderId: string,
): Promise<ProviderPaymentUpdate | null> {
  if (providerOrderId.startsWith("simulado-")) return null;
  const order = await call<ProviderOrder>(
    "GET",
    `/v1/orders/${providerOrderId}`,
  );
  return toUpdate(order, providerOrderId);
}
