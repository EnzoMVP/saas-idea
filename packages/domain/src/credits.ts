// Regras de crédito (§5.1, §5.2, §5.4, §6.9). Puras: o banco aplica o que estas funções decidem.

import {
  CREDIT_PACKS,
  type CreditEntryKind,
  type CreditPack,
  LOW_BALANCE_THRESHOLD,
  MAX_HELD_ITEMS_PER_STORE,
} from "./index";

export interface CreditState {
  /** Saldo total (inclui reservados). */
  balance: number;
  reserved: number;
}

/** Disponível = saldo − reservado. */
export function availableCredits(state: CreditState): number {
  return state.balance - state.reserved;
}

/** Invariantes do saldo (iguais às CHECK do banco). */
export function isValidCreditState(state: CreditState): boolean {
  return (
    Number.isInteger(state.balance) &&
    Number.isInteger(state.reserved) &&
    state.balance >= 0 &&
    state.reserved >= 0 &&
    state.reserved <= state.balance
  );
}

/** Variação aplicada por cada tipo de lançamento do extrato, para `n` créditos. */
export function ledgerDelta(
  kind: Exclude<CreditEntryKind, "manual_adjustment">,
  n: number,
): { balanceDelta: number; reservedDelta: number } {
  switch (kind) {
    case "purchase":
    case "coupon_bonus":
    case "trial_credit":
      return { balanceDelta: n, reservedDelta: 0 };
    case "trial_expired":
      return { balanceDelta: -n, reservedDelta: 0 };
    case "reserve":
      return { balanceDelta: 0, reservedDelta: n };
    case "release":
      return { balanceDelta: 0, reservedDelta: -n };
    case "consume":
      return { balanceDelta: -n, reservedDelta: -n };
  }
}

/** Aplica uma variação e devolve o novo estado (lança se violar as invariantes). */
export function applyCreditDelta(
  state: CreditState,
  delta: { balanceDelta: number; reservedDelta: number },
): CreditState {
  const next = {
    balance: state.balance + delta.balanceDelta,
    reserved: state.reserved + delta.reservedDelta,
  };
  if (!isValidCreditState(next)) {
    throw new Error(
      `movimentação inválida: saldo ${next.balance}, reservado ${next.reserved}`,
    );
  }
  return next;
}

export type SubmissionDecision =
  /** Saldo disponível cobre: reserva e vai para "aguardando aprovação". */
  | "reserve"
  /** Sem saldo, mas cabe na fila de espera: "aguardando créditos". */
  | "hold"
  /** Sem saldo e fila cheia: a loja não está aceitando pedidos. */
  | "reject";

/**
 * O que fazer com um pedido novo (§5.2).
 * `heldItems` = soma dos créditos dos pedidos já em espera na loja.
 */
export function decideSubmission(input: {
  available: number;
  needed: number;
  heldItems: number;
  maxHeldItems?: number;
}): SubmissionDecision {
  if (input.available >= input.needed) return "reserve";
  const max = input.maxHeldItems ?? MAX_HELD_ITEMS_PER_STORE;
  return input.heldItems + input.needed <= max ? "hold" : "reject";
}

/**
 * Pedidos em espera que recebem reserva após uma recarga (ou liberação de créditos).
 * `held` já vem em ordem de chegada. Percorre na ordem e reserva cada pedido que cabe no
 * disponível restante: um pedido grande que ainda não cabe não trava os menores atrás dele
 * (o mesmo vale para pedidos novos, que reservam direto se houver saldo).
 */
export function pickHeldOrdersToPromote<T extends { creditsRequired: number }>(
  available: number,
  held: readonly T[],
): T[] {
  const picked: T[] = [];
  let left = available;
  for (const order of held) {
    if (order.creditsRequired <= left) {
      picked.push(order);
      left -= order.creditsRequired;
    }
  }
  return picked;
}

/** Saldo baixo: ≤ LOW_BALANCE_THRESHOLD disponíveis. */
export function isLowBalance(available: number): boolean {
  return available <= LOW_BALANCE_THRESHOLD;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Avisa saldo baixo no máximo uma vez por dia (§6.9). */
export function shouldNotifyLowBalance(
  available: number,
  lastNotifiedAt: Date | null,
  now: Date,
): boolean {
  if (!isLowBalance(available)) return false;
  return (
    lastNotifiedAt === null ||
    now.getTime() - lastNotifiedAt.getTime() >= DAY_MS
  );
}

export function findCreditPack(key: string): CreditPack | undefined {
  return CREDIT_PACKS.find((p) => p.key === key);
}

/** Preço por crédito (em centavos, pode ter fração). */
export function pricePerCreditCents(pack: CreditPack): number {
  return pack.priceCents / pack.credits;
}

/** Rótulos do extrato (§5.4). */
export const CREDIT_ENTRY_LABELS: Record<CreditEntryKind, string> = {
  purchase: "Compra de créditos",
  manual_adjustment: "Ajuste manual",
  reserve: "Reserva para pedido",
  release: "Reserva liberada",
  consume: "Crédito usado",
  coupon_bonus: "Bônus do cupom",
  trial_credit: "Mês grátis (convite)",
  trial_expired: "Fim do mês grátis",
};
