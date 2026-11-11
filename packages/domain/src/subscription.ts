// Assinatura mensal (§5.5). Puras: o banco, o webhook e o worker aplicam o que estas funções decidem.
//
// Quem cobra é o Mercado Pago: uma assinatura (`/preapproval`) criada com o cartão da vendedora cobra o
// plano todo mês e tenta de novo sozinha quando o cartão recusa. Cada cobrança aprovada coloca os
// créditos do plano no saldo (o que sobra acumula). Subir de plano é na hora (paga a diferença
// proporcional aos dias que faltam e a diferença de créditos entra já); descer vale na cobrança seguinte.

import type { CreditPack } from "./index";
import { CREDIT_PACKS } from "./index";

export const SUBSCRIPTION_STATUSES = [
  "pending", // criada aqui, ainda sem resposta do Mercado Pago
  "authorized", // assinatura aceita no Mercado Pago, aguardando a primeira cobrança aprovada
  "active", // última cobrança aprovada
  "past_due", // última cobrança recusada (o Mercado Pago tenta de novo) ou estornada
  "cancelled", // cancelada (pela vendedora, pelo Mercado Pago ou primeira cobrança recusada)
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Não canceladas: no máximo uma por pessoa. */
export const LIVE_SUBSCRIPTION_STATUSES = [
  "pending",
  "authorized",
  "active",
  "past_due",
] as const satisfies readonly SubscriptionStatus[];

export function isLiveSubscription(status: SubscriptionStatus): boolean {
  return status !== "cancelled";
}

/** Menor cobrança avulsa no cartão (diferença do upgrade). */
export const MIN_CHARGE_CENTS = 100;

/**
 * Mesmo dia do mês seguinte, no mesmo horário. Mês sem esse dia → último dia do mês
 * (31/01 → 28/02 ou 29/02; 31/03 → 30/04). Calculado em UTC (o horário de Brasília não tem horário de verão).
 */
export function addOneMonth(from: Date): Date {
  return addMonths(from, 1);
}

export function addMonths(from: Date, months: number): Date {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + months;
  const day = from.getUTCDate();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      y,
      m,
      Math.min(day, lastDay),
      from.getUTCHours(),
      from.getUTCMinutes(),
      from.getUTCSeconds(),
      from.getUTCMilliseconds(),
    ),
  );
}

/** Plano mais caro = upgrade (na hora); mais barato = downgrade (na próxima cobrança). */
export function planChangeKind(
  current: Pick<CreditPack, "key" | "priceCents"> | null,
  next: Pick<CreditPack, "key" | "priceCents">,
): "same" | "upgrade" | "downgrade" {
  if (!current) return "upgrade";
  if (current.key === next.key) return "same";
  return next.priceCents > current.priceCents ? "upgrade" : "downgrade";
}

export interface UpgradeQuote {
  /** Cobrado agora no cartão: diferença de preço proporcional aos dias que faltam (mínimo MIN_CHARGE_CENTS). */
  amountCents: number;
  /** Entram agora: diferença de créditos entre os planos (inteira). */
  credits: number;
  /** Fração do mês que falta (0–1). */
  remainingFraction: number;
}

/**
 * Upgrade no meio do mês: paga a diferença de preço proporcional ao tempo que falta até a próxima
 * cobrança e recebe na hora a diferença de créditos. Da próxima cobrança em diante, o preço novo.
 * Sem vencimento conhecido (ou já vencido): cobra a diferença inteira.
 */
export function quoteUpgrade(input: {
  current: Pick<CreditPack, "credits" | "priceCents">;
  next: Pick<CreditPack, "credits" | "priceCents">;
  periodEnd: Date | null;
  now: Date;
}): UpgradeQuote {
  const { current, next, periodEnd, now } = input;
  const diff = next.priceCents - current.priceCents;
  if (diff <= 0) throw new Error("upgrade exige um plano mais caro");
  let fraction = 1;
  if (periodEnd && periodEnd.getTime() > now.getTime()) {
    const start = addMonths(periodEnd, -1);
    const total = periodEnd.getTime() - start.getTime();
    fraction = Math.min(1, (periodEnd.getTime() - now.getTime()) / total);
  }
  return {
    amountCents: Math.max(MIN_CHARGE_CENTS, Math.round(diff * fraction)),
    credits: next.credits - current.credits,
    remainingFraction: fraction,
  };
}

/** Plano de uma cobrança pelo valor (o Mercado Pago só conhece o valor); null = nenhum bate. */
export function packForAmount(amountCents: number): CreditPack | null {
  return CREDIT_PACKS.find((p) => p.priceCents === amountCents) ?? null;
}

/** Status da assinatura no Mercado Pago (`preapproval.status`) → o nosso. null = não muda. */
export function mapPreapprovalStatus(
  status: string | undefined,
): "authorized" | "pending" | "cancelled" | null {
  switch (status) {
    case "authorized":
      return "authorized";
    case "pending":
      return "pending";
    case "paused":
    case "cancelled":
      return "cancelled";
    default:
      return null;
  }
}

export type ChargeStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "refunded";

/** Status de um pagamento no Mercado Pago (`payment.status`) → o nosso. */
export function mapPaymentStatus(status: string | undefined): ChargeStatus {
  switch (status) {
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "cancelled":
      return "cancelled";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return "pending";
  }
}

/**
 * Cobrança mensal (`/authorized_payments/{id}`, a "fatura" da assinatura) → status do nosso pagamento.
 * O que vale é o pagamento dentro dela; sem pagamento ainda, a fatura recusada em nova tentativa
 * (`recycling`) conta como recusada (a assinatura vai para `past_due`).
 */
export function mapInvoiceStatus(input: {
  invoiceStatus: string | undefined;
  paymentStatus: string | undefined;
}): ChargeStatus {
  if (input.paymentStatus) return mapPaymentStatus(input.paymentStatus);
  switch (input.invoiceStatus) {
    case "processed":
      return "approved";
    case "recycling":
      return "rejected";
    case "cancelled":
      return "cancelled";
    default:
      return "pending";
  }
}

/** Assinatura depois de uma cobrança mensal resolvida. null = não muda. */
export function subscriptionAfterCharge(input: {
  status: SubscriptionStatus;
  charge: ChargeStatus;
  paidAt: Date;
  /** `next_payment_date` do Mercado Pago, quando houver. */
  nextPaymentDate: Date | null;
}): { status: SubscriptionStatus; periodEnd?: Date } | null {
  if (input.status === "cancelled") {
    // Cancelada: um pagamento aprovado que chegue atrasado só estende o acesso ao mês pago.
    return input.charge === "approved"
      ? { status: "cancelled", periodEnd: addOneMonth(input.paidAt) }
      : null;
  }
  switch (input.charge) {
    case "approved":
      return {
        status: "active",
        periodEnd:
          input.nextPaymentDate &&
          input.nextPaymentDate.getTime() > input.paidAt.getTime()
            ? input.nextPaymentDate
            : addOneMonth(input.paidAt),
      };
    case "rejected":
    case "refunded":
      return { status: "past_due" };
    default:
      return null;
  }
}

/**
 * Situação para as telas:
 * - `processing`: assinou e a primeira cobrança ainda não foi aprovada;
 * - `active`: em dia; `past_due`: cobrança recusada (troque o cartão; o Mercado Pago tenta de novo);
 * - `cancelled`: cancelada (os créditos continuam; pode assinar de novo);
 * - `none`: nunca assinou (lojas antigas/de teste).
 */
export type SubscriptionView =
  | "processing"
  | "active"
  | "past_due"
  | "cancelled"
  | "none";

export function subscriptionView(
  s: { status: SubscriptionStatus; currentPeriodEnd: Date | null } | null,
): SubscriptionView {
  if (!s) return "none";
  switch (s.status) {
    case "pending":
    case "authorized":
      return s.currentPeriodEnd ? "active" : "processing";
    case "active":
      return "active";
    case "past_due":
      return "past_due";
    case "cancelled":
      return "cancelled";
  }
}

/**
 * Assinatura em dia (regra única de acesso, briefing §5): ativa até o fim do mês pago, ou cancelada
 * ainda dentro do mês pago. A loja nunca sai do ar por isso: o que limita os pedidos é o saldo de créditos.
 */
export function hasActiveSubscription(
  s: { status: SubscriptionStatus; currentPeriodEnd: Date | null } | null,
  now: Date,
): boolean {
  if (!s?.currentPeriodEnd) return false;
  if (s.status === "past_due" || s.status === "pending") return false;
  return now.getTime() <= s.currentPeriodEnd.getTime();
}
