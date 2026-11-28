// Métricas do negócio para o dono da plataforma (spec §9). Puras: o admin busca os números no banco e estas
// funções decidem o que eles significam.

import type { SubscriptionStatus } from "./subscription";

/** Janela do uso do plano: créditos consumidos nos últimos N dias (≈ um mês de plano). */
export const USAGE_WINDOW_DAYS = 30;
/** Usou pelo menos isto do plano na janela: perto do limite, boa hora de oferecer o plano maior. */
export const USAGE_HIGH_RATIO = 0.8;
/** Usou no máximo isto: pouco uso, risco de cancelar. */
export const USAGE_LOW_RATIO = 0.2;
/** Assinante há menos dias que isto ainda está começando: pouco uso não é alerta. */
export const USAGE_GRACE_DAYS = 14;

export type UsageLevel = "high" | "normal" | "low";

export interface PlanUsage {
  /** Créditos consumidos na janela ÷ créditos do plano por mês (pode passar de 1). */
  ratio: number;
  level: UsageLevel;
}

export function planUsage(consumed: number, planCredits: number): PlanUsage {
  const ratio = planCredits > 0 ? Math.max(0, consumed) / planCredits : 0;
  const level: UsageLevel =
    ratio >= USAGE_HIGH_RATIO
      ? "high"
      : ratio <= USAGE_LOW_RATIO
        ? "low"
        : "normal";
  return { ratio, level };
}

/** Pouco uso só vira alerta para quem já assina há algum tempo (as primeiras semanas são de montar a loja). */
export function isLowUsageAlert(
  usage: PlanUsage,
  subscribedSince: Date | null,
  now: Date = new Date(),
): boolean {
  if (usage.level !== "low" || !subscribedSince) return false;
  return now.getTime() - subscribedSince.getTime() >= USAGE_GRACE_DAYS * DAY;
}

const DAY = 24 * 60 * 60 * 1000;

export interface RecurringRevenue {
  /** Soma das mensalidades em dia (status active): o que entra por mês se ninguém cancelar. */
  mrrCents: number;
  /** Mensalidades com cobrança recusada (past_due): o Mercado Pago ainda tenta; pode voltar ou cair. */
  atRiskCents: number;
  payingCount: number;
  pastDueCount: number;
}

export function recurringRevenue(
  subs: ReadonlyArray<{ status: SubscriptionStatus; priceCents: number }>,
): RecurringRevenue {
  const out: RecurringRevenue = {
    mrrCents: 0,
    atRiskCents: 0,
    payingCount: 0,
    pastDueCount: 0,
  };
  for (const s of subs) {
    if (s.status === "active") {
      out.mrrCents += s.priceCents;
      out.payingCount++;
    } else if (s.status === "past_due") {
      out.atRiskCents += s.priceCents;
      out.pastDueCount++;
    }
  }
  return out;
}

/**
 * Taxa de cancelamento do mês: assinantes pagantes que cancelaram no mês ÷ assinantes pagantes no início do mês.
 * null quando não havia ninguém no início (sem base para a taxa).
 */
export function churnRate(
  payingAtMonthStart: number,
  cancelledThisMonth: number,
): number | null {
  if (payingAtMonthStart <= 0) return null;
  return Math.max(0, cancelledThisMonth) / payingAtMonthStart;
}
