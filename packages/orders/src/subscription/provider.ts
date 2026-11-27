// Assinatura mensal no Mercado Pago (pesquisa técnica §14.1): API de Assinaturas sem plano associado
// (`/preapproval` autorizada direto com o token do cartão). Quem guarda o cartão e cobra todo mês é o
// Mercado Pago; cada cobrança é uma fatura (`/authorized_payments/{id}`). A diferença do upgrade é um
// pagamento avulso no cartão (`/v1/payments`) com um token novo do Card Payment Brick.
// O token do cartão é de uso único e nunca é guardado nem logado.
//
// Sem MERCADOPAGO_ACCESS_TOKEN (desenvolvimento) tudo é simulado em ./index.ts: nada aqui é chamado.

const API = "https://api.mercadopago.com";

export function subscriptionProviderEnabled(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

/** Simulação só fora de produção e sem token. */
export function subscriptionSimulationEnabled(): boolean {
  return (
    !subscriptionProviderEnabled() && process.env.NODE_ENV !== "production"
  );
}

export const centsToDecimal = (cents: number) =>
  Number((cents / 100).toFixed(2));

export function decimalToCents(
  value: string | number | undefined | null,
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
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

/** Recusa definitiva do Mercado Pago (dados/cartão inválidos): repetir não adianta. */
export function isProviderRefusal(err: unknown): boolean {
  return err instanceof ProviderError && err.status >= 400 && err.status < 500;
}

/**
 * Recusa por credencial (401/403: token errado, credencial sem permissão ou de outro ambiente, ex.:
 * "Unauthorized use of live credentials"). Nada foi cobrado, mas a culpa é da configuração, não do
 * cartão: a tela não pode dizer "cartão recusado".
 */
export function isProviderAuthError(err: unknown): boolean {
  return (
    err instanceof ProviderError && (err.status === 401 || err.status === 403)
  );
}

async function call<T>(
  method: "GET" | "POST" | "PUT",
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
    signal: AbortSignal.timeout(20_000),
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

const dateOrNull = (v: string | null | undefined): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export interface ProviderPreapproval {
  id: string;
  status: string | undefined;
  externalReference: string | null;
  amountCents: number | null;
  nextPaymentDate: Date | null;
}

interface RawPreapproval {
  id?: string;
  status?: string;
  external_reference?: string | number | null;
  next_payment_date?: string | null;
  auto_recurring?: { transaction_amount?: number | string };
}

function toPreapproval(raw: RawPreapproval): ProviderPreapproval {
  if (!raw.id) throw new Error("preapproval sem id na resposta");
  return {
    id: raw.id,
    status: raw.status,
    externalReference:
      raw.external_reference === undefined || raw.external_reference === null
        ? null
        : String(raw.external_reference),
    amountCents: decimalToCents(raw.auto_recurring?.transaction_amount),
    nextPaymentDate: dateOrNull(raw.next_payment_date),
  };
}

/**
 * Cria a assinatura já autorizada com o cartão (`status: "authorized"` + `card_token_id`). Sem
 * `startDate`, o Mercado Pago cobra o primeiro mês logo em seguida; com data futura (reassinar dentro
 * do mês já pago), a primeira cobrança fica para essa data.
 */
export async function createPreapproval(input: {
  /** Nosso id da assinatura: external_reference e chave de idempotência. */
  subscriptionId: string;
  payerEmail: string;
  cardTokenId: string;
  amountCents: number;
  reason: string;
  backUrl: string;
  startDate?: Date | null;
}): Promise<ProviderPreapproval> {
  const raw = await call<RawPreapproval>(
    "POST",
    "/preapproval",
    {
      reason: input.reason,
      external_reference: input.subscriptionId,
      payer_email: payerEmailFor(input.payerEmail),
      card_token_id: input.cardTokenId,
      back_url: input.backUrl,
      status: "authorized",
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: centsToDecimal(input.amountCents),
        currency_id: "BRL",
        ...(input.startDate
          ? { start_date: input.startDate.toISOString() }
          : {}),
      },
    },
    input.subscriptionId,
  );
  return toPreapproval(raw);
}

/** Troca o cartão, o valor das próximas cobranças ou cancela (`status: "cancelled"`). */
export async function updatePreapproval(
  id: string,
  change: {
    cardTokenId?: string;
    amountCents?: number;
    status?: "cancelled" | "paused" | "authorized";
  },
): Promise<ProviderPreapproval> {
  const raw = await call<RawPreapproval>(
    "PUT",
    `/preapproval/${encodeURIComponent(id)}`,
    {
      ...(change.cardTokenId ? { card_token_id: change.cardTokenId } : {}),
      ...(change.amountCents !== undefined
        ? {
            auto_recurring: {
              transaction_amount: centsToDecimal(change.amountCents),
              currency_id: "BRL",
            },
          }
        : {}),
      ...(change.status ? { status: change.status } : {}),
    },
  );
  return toPreapproval(raw);
}

/** Assinatura pelo nosso id (quando a criação não respondeu e não sabemos o id do Mercado Pago). */
export async function findPreapprovalByReference(
  subscriptionId: string,
): Promise<ProviderPreapproval | null> {
  const res = await call<{ results?: RawPreapproval[] }>(
    "GET",
    `/preapproval/search?external_reference=${encodeURIComponent(subscriptionId)}`,
  );
  const first = res.results?.[0];
  return first ? toPreapproval(first) : null;
}

export async function getPreapproval(id: string): Promise<ProviderPreapproval> {
  return toPreapproval(
    await call<RawPreapproval>("GET", `/preapproval/${encodeURIComponent(id)}`),
  );
}

/** Uma fatura (cobrança mensal) da assinatura. */
export interface ProviderInvoice {
  id: string;
  preapprovalId: string | null;
  status: string | undefined;
  paymentId: string | null;
  paymentStatus: string | undefined;
  amountCents: number | null;
  /** Quando a cobrança aconteceu (ou foi tentada). */
  date: Date | null;
  raw: unknown;
}

interface RawInvoice {
  id?: string | number;
  preapproval_id?: string;
  status?: string;
  transaction_amount?: number | string;
  debit_date?: string | null;
  date_created?: string | null;
  last_modified?: string | null;
  payment?: { id?: string | number; status?: string; status_detail?: string };
}

function toInvoice(raw: RawInvoice): ProviderInvoice {
  if (raw.id === undefined) throw new Error("fatura sem id na resposta");
  return {
    id: String(raw.id),
    preapprovalId: raw.preapproval_id ?? null,
    status: raw.status,
    paymentId:
      raw.payment?.id === undefined || raw.payment?.id === null
        ? null
        : String(raw.payment.id),
    paymentStatus: raw.payment?.status,
    amountCents: decimalToCents(raw.transaction_amount),
    date: dateOrNull(raw.debit_date ?? raw.last_modified ?? raw.date_created),
    raw,
  };
}

export async function getInvoice(id: string): Promise<ProviderInvoice> {
  return toInvoice(
    await call<RawInvoice>(
      "GET",
      `/authorized_payments/${encodeURIComponent(id)}`,
    ),
  );
}

/** O Mercado Pago recusa `limit` acima de 15 nesta busca ("Invalid value for limit", HTTP 400). */
const INVOICE_PAGE_SIZE = 15;
/** Teto de páginas por conciliação: 20 × 15 = 300 faturas (25 anos de mensalidades). */
const INVOICE_MAX_PAGES = 20;

/** Faturas de uma assinatura (conciliação, quando um webhook se perde), todas as páginas. */
export async function searchInvoices(
  preapprovalId: string,
): Promise<ProviderInvoice[]> {
  const invoices: ProviderInvoice[] = [];
  for (let page = 0; page < INVOICE_MAX_PAGES; page++) {
    const offset = page * INVOICE_PAGE_SIZE;
    const res = await call<{
      results?: RawInvoice[];
      paging?: { total?: number };
    }>(
      "GET",
      `/authorized_payments/search?preapproval_id=${encodeURIComponent(preapprovalId)}&limit=${INVOICE_PAGE_SIZE}&offset=${offset}`,
    );
    const results = res.results ?? [];
    invoices.push(...results.map(toInvoice));
    const total = res.paging?.total;
    if (
      results.length < INVOICE_PAGE_SIZE ||
      (total !== undefined && offset + results.length >= total)
    )
      break;
  }
  return invoices;
}

export interface ProviderCardPayment {
  id: string;
  status: string | undefined;
  statusDetail: string | undefined;
  externalReference: string | null;
  amountCents: number | null;
  raw: unknown;
}

interface RawPayment {
  id?: string | number;
  status?: string;
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount?: number | string;
}

function toCardPayment(raw: RawPayment): ProviderCardPayment {
  if (raw.id === undefined) throw new Error("pagamento sem id na resposta");
  return {
    id: String(raw.id),
    status: raw.status,
    statusDetail: raw.status_detail,
    externalReference: raw.external_reference ?? null,
    amountCents: decimalToCents(raw.transaction_amount),
    raw,
  };
}

/** Pagamento avulso no cartão (diferença do upgrade), à vista, com o token do Brick. */
export async function createCardPayment(input: {
  /** Nosso id do pagamento: external_reference e chave de idempotência. */
  paymentId: string;
  amountCents: number;
  cardTokenId: string;
  paymentMethodId: string;
  issuerId?: string | null;
  payerEmail: string;
  description: string;
  notificationUrl?: string | null;
}): Promise<ProviderCardPayment> {
  const raw = await call<RawPayment>(
    "POST",
    "/v1/payments",
    {
      transaction_amount: centsToDecimal(input.amountCents),
      token: input.cardTokenId,
      payment_method_id: input.paymentMethodId,
      ...(input.issuerId ? { issuer_id: input.issuerId } : {}),
      installments: 1,
      description: input.description,
      external_reference: input.paymentId,
      payer: { email: payerEmailFor(input.payerEmail) },
      ...(input.notificationUrl
        ? { notification_url: input.notificationUrl }
        : {}),
    },
    input.paymentId,
  );
  return toCardPayment(raw);
}

export async function getCardPayment(id: string): Promise<ProviderCardPayment> {
  return toCardPayment(
    await call<RawPayment>("GET", `/v1/payments/${encodeURIComponent(id)}`),
  );
}

/** Pagamento avulso pelo nosso id (quando a criação não respondeu). */
export async function findCardPaymentByReference(
  paymentId: string,
): Promise<ProviderCardPayment | null> {
  const res = await call<{ results?: RawPayment[] }>(
    "GET",
    `/v1/payments/search?external_reference=${encodeURIComponent(paymentId)}&sort=date_created&criteria=desc`,
  );
  const first = res.results?.[0];
  return first ? toCardPayment(first) : null;
}

/**
 * Só no ambiente de teste (staging): com credenciais de TESTE, o Mercado Pago exige que quem paga
 * também seja um usuário de teste ("Both payer and collector must be real or test users"). Com
 * MERCADOPAGO_TEST_PAYER_EMAIL definido, todo pagamento sai em nome desse comprador de teste.
 * Nunca definir em produção.
 */
function payerEmailFor(email: string): string {
  return process.env.MERCADOPAGO_TEST_PAYER_EMAIL?.trim() || email;
}
