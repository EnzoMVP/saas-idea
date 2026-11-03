// Calculadora de horas economizadas da landing e da tela de compra de créditos (spec §8, §6.10).
import { CREDIT_PACKS, type CreditPack } from "./index";

/** Faixa e valor inicial dos controles da calculadora (landing e tela de créditos). */
export const SAVINGS_MIN_PRODUCTS = 10;
export const SAVINGS_MAX_PRODUCTS = 500;
export const SAVINGS_DEFAULT_MINUTES = 20;

export interface SavingsInput {
  /** Produtos personalizados feitos por mês (configurações únicas = créditos). */
  productsPerMonth: number;
  /** Minutos que a vendedora gasta hoje montando a arte de cada produto. */
  minutesPerProduct: number;
}

export interface SavingsEstimate {
  /** Horas economizadas por mês, arredondadas a 1 casa decimal. */
  hoursSaved: number;
  /** Pacote que cobre um mês de produção (ver `recommendPack`). */
  recommendedPack: CreditPack;
  /** Quantos meses o pacote recomendado dura nesse ritmo (0 sem produtos). */
  packMonths: number;
  /** Custo mensal = produtos × preço por produto do pacote recomendado (centavos). */
  monthlyCostCents: number;
  /** Custo por hora economizada (centavos); 0 quando não há horas economizadas. */
  costPerHourCents: number;
}

/** Preço por produto de um pacote, em centavos (pode ter fração; arredonde só na exibição). */
export function packUnitPriceCents(pack: CreditPack): number {
  return pack.priceCents / pack.credits;
}

/**
 * Preço por produto para mostrar (centavos inteiros): **arredonda para baixo**, como preço de vitrine.
 * Inicial R$ 89,90 / 30 = R$ 2,99 · Popular R$ 159,90 / 80 = R$ 1,99 · Escala R$ 599 / 400 = R$ 1,49.
 */
export function packUnitPriceDisplayCents(pack: CreditPack): number {
  return Math.floor(packUnitPriceCents(pack) + 1e-9);
}

/**
 * Economia por produto de um pacote em relação ao menor pacote, em % inteiro arredondado
 * (Popular 33%, Escala 50%). O menor pacote dá 0.
 */
export function packDiscountPercent(
  pack: CreditPack,
  packs: readonly CreditPack[] = CREDIT_PACKS,
): number {
  const smallest = [...packs].sort((a, b) => a.credits - b.credits)[0];
  if (!smallest) return 0;
  const base = packUnitPriceCents(smallest);
  if (base <= 0) return 0;
  return Math.max(0, Math.round((1 - packUnitPriceCents(pack) / base) * 100));
}

function sanitize(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Pacote recomendado para um mês de produção: o mais barato (menor preço total) entre os
 * pacotes que cobrem o mês inteiro (créditos ≥ produtos/mês). Se nenhum cobre, o maior pacote.
 *
 * Por que não "o menor preço por produto entre os que cobrem": como o preço unitário cai com o
 * tamanho do pacote, essa regra recomendaria sempre o maior pacote — R$ 599 para quem faz 10
 * produtos por mês. Ver relatório da área landing/admin.
 */
export function recommendPack(
  productsPerMonth: number,
  packs: readonly CreditPack[] = CREDIT_PACKS,
): CreditPack {
  const needed = Math.ceil(sanitize(productsPerMonth));
  const sorted = [...packs].sort((a, b) => a.credits - b.credits);
  const largest = sorted[sorted.length - 1];
  if (!largest) throw new Error("savings: nenhum pacote de créditos definido");
  const covering = sorted
    .filter((p) => p.credits >= needed)
    .sort((a, b) => a.priceCents - b.priceCents);
  return covering[0] ?? largest;
}

export function estimateSavings(
  input: SavingsInput,
  packs: readonly CreditPack[] = CREDIT_PACKS,
): SavingsEstimate {
  const products = Math.round(sanitize(input.productsPerMonth));
  const minutes = sanitize(input.minutesPerProduct);
  const hoursSaved = Math.round(((products * minutes) / 60) * 10) / 10;
  const recommendedPack = recommendPack(products, packs);
  const monthlyCostCents = Math.round(
    products * packUnitPriceCents(recommendedPack),
  );
  const costPerHourCents =
    hoursSaved > 0 ? Math.round(monthlyCostCents / hoursSaved) : 0;
  return {
    hoursSaved,
    recommendedPack,
    packMonths: products > 0 ? recommendedPack.credits / products : 0,
    monthlyCostCents,
    costPerHourCents,
  };
}
