// Calculadora de horas economizadas (§8; usada na landing e na tela de créditos).

import { CREDIT_PACKS, type CreditPack } from "./index";

export const SAVINGS_MIN_PRODUCTS = 10;
export const SAVINGS_MAX_PRODUCTS = 500;
export const SAVINGS_DEFAULT_MINUTES = 20;

export interface SavingsInput {
  /** Produtos personalizados por mês (10–500). */
  productsPerMonth: number;
  /** Minutos que a vendedora leva hoje para fazer cada capa (padrão 20). */
  minutesPerProduct: number;
}

export interface SavingsEstimate {
  /** Horas economizadas por mês. */
  hoursSaved: number;
  /** Menor pacote que cobre um mês inteiro (ou o maior, se nenhum cobrir). */
  recommendedPack: CreditPack;
  /** Quantos meses o pacote recomendado dura nesse ritmo. */
  packMonths: number;
  /** Custo mensal em créditos (produtos × preço por crédito do pacote), em centavos. */
  monthlyCostCents: number;
  /** Custo por hora economizada, em centavos (0 se não há horas economizadas). */
  costPerHourCents: number;
}

function clampInt(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, Math.round(v)));
}

export function estimateSavings(input: SavingsInput): SavingsEstimate {
  const products = clampInt(
    input.productsPerMonth,
    SAVINGS_MIN_PRODUCTS,
    SAVINGS_MAX_PRODUCTS,
  );
  const minutes = Number.isFinite(input.minutesPerProduct)
    ? Math.max(0, input.minutesPerProduct)
    : SAVINGS_DEFAULT_MINUTES;
  const sorted = [...CREDIT_PACKS].sort((a, b) => a.credits - b.credits);
  const largest = sorted[sorted.length - 1];
  if (!largest) throw new Error("nenhum pacote de créditos configurado");
  const pack = sorted.find((p) => p.credits >= products) ?? largest;

  const hoursSaved = (products * minutes) / 60;
  const monthlyCostCents = Math.round(
    (products * pack.priceCents) / pack.credits,
  );
  return {
    hoursSaved,
    recommendedPack: pack,
    packMonths: pack.credits / products,
    monthlyCostCents,
    costPerHourCents:
      hoursSaved > 0 ? Math.round(monthlyCostCents / hoursSaved) : 0,
  };
}
