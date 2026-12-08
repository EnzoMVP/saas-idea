// Extrato de créditos. Toda movimentação: trava a linha da loja (SELECT ... FOR UPDATE), grava
// `credit_ledger` e atualiza `stores.credit_balance/credit_reserved` na MESMA transação.
// Ver apps/web/src/lib/credits/README.md e docs/ESPECIFICACAO.md §5.

import { getSystemDb, schema, type Tx, withStore } from "@capaki/db";
import {
  applyCreditDelta,
  availableCredits,
  type CreditEntryKind,
  type CreditState,
  ledgerDelta,
  shouldNotifyLowBalance,
} from "@capaki/domain";
import { and, eq, sql } from "drizzle-orm";
import { OrdersError } from "./errors";
import { dispatchJobs, job } from "./jobs";
import { promoteHeldOrders } from "./transitions";

const { stores, creditLedger } = schema;

export interface Balance {
  balance: number;
  reserved: number;
  available: number;
}

export interface LedgerMove extends Balance {
  entryId: string;
  /** O disponível caiu para ≤ 5 e a vendedora ainda não foi avisada hoje (já marcado na loja). */
  lowBalanceAlert: boolean;
}

export interface LockedStore extends CreditState {
  id: string;
  lowBalanceNotifiedAt: Date | null;
}

/** Trava a loja até o fim da transação. Toda regra que depende do saldo começa por aqui. */
export async function lockStore(tx: Tx, storeId: string): Promise<LockedStore> {
  const [row] = await tx
    .select({
      id: stores.id,
      balance: stores.creditBalance,
      reserved: stores.creditReserved,
      lowBalanceNotifiedAt: stores.lowBalanceNotifiedAt,
    })
    .from(stores)
    .where(eq(stores.id, storeId))
    .for("update");
  if (!row) throw new OrdersError("not_found", "Loja não encontrada.");
  return row;
}

interface MoveInput {
  kind: CreditEntryKind;
  balanceDelta: number;
  reservedDelta: number;
  orderId?: string | null;
  paymentId?: string | null;
  reason?: string | null;
  actor: string;
  now?: Date;
}

async function move(
  tx: Tx,
  storeId: string,
  input: MoveInput,
): Promise<LedgerMove> {
  const store = await lockStore(tx, storeId);
  let next: CreditState;
  try {
    next = applyCreditDelta(store, input);
  } catch {
    throw new OrdersError(
      "insufficient_credits",
      "Créditos insuficientes para esta movimentação.",
    );
  }
  const now = input.now ?? new Date();
  const before = availableCredits(store);
  const after = availableCredits(next);
  const lowBalanceAlert =
    after < before &&
    shouldNotifyLowBalance(after, store.lowBalanceNotifiedAt, now);

  await tx
    .update(stores)
    .set({
      creditBalance: next.balance,
      creditReserved: next.reserved,
      ...(lowBalanceAlert ? { lowBalanceNotifiedAt: now } : {}),
    })
    .where(eq(stores.id, storeId));
  const [entry] = await tx
    .insert(creditLedger)
    .values({
      storeId,
      kind: input.kind,
      balanceDelta: input.balanceDelta,
      reservedDelta: input.reservedDelta,
      balanceAfter: next.balance,
      reservedAfter: next.reserved,
      orderId: input.orderId ?? null,
      paymentId: input.paymentId ?? null,
      reason: input.reason ?? null,
      actor: input.actor,
      // Hora real da linha (o default now() é o início da transação): movimentos da mesma
      // transação — compra + reservas da fila — ficam em ordem no extrato.
      createdAt: sql`clock_timestamp()`,
    })
    .returning({ id: creditLedger.id });
  if (!entry) throw new Error("falha ao gravar o extrato");
  return {
    entryId: entry.id,
    balance: next.balance,
    reserved: next.reserved,
    available: after,
    lowBalanceAlert,
  };
}

function assertPositive(n: number): void {
  if (!Number.isInteger(n) || n <= 0)
    throw new OrdersError("invalid_amount", "Quantidade de créditos inválida.");
}

/** Reserva `n` créditos para um pedido (envio com saldo ou promoção da fila de espera). */
export function reserveCredits(
  tx: Tx,
  storeId: string,
  orderId: string,
  n: number,
  actor = "system",
): Promise<LedgerMove> {
  assertPositive(n);
  return move(tx, storeId, {
    kind: "reserve",
    ...ledgerDelta("reserve", n),
    orderId,
    actor,
  });
}

/** Devolve a reserva (recusa, cancelamento, expiração). */
export function releaseCredits(
  tx: Tx,
  storeId: string,
  orderId: string,
  n: number,
  actor = "system",
): Promise<LedgerMove> {
  assertPositive(n);
  return move(tx, storeId, {
    kind: "release",
    ...ledgerDelta("release", n),
    orderId,
    actor,
  });
}

/** Consome a reserva na aprovação (sai do reservado e do saldo). */
export function consumeCredits(
  tx: Tx,
  storeId: string,
  orderId: string,
  n: number,
  actor = "system",
): Promise<LedgerMove> {
  assertPositive(n);
  return move(tx, storeId, {
    kind: "consume",
    ...ledgerDelta("consume", n),
    orderId,
    actor,
  });
}

/**
 * Credita uma compra aprovada. Quem chama também deve promover a fila de espera
 * (`promoteHeldOrders`) na mesma transação — `approvePayment` já faz as duas coisas.
 */
export function addPurchasedCredits(
  tx: Tx,
  storeId: string,
  paymentId: string,
  n: number,
): Promise<LedgerMove> {
  assertPositive(n);
  return move(tx, storeId, {
    kind: "purchase",
    ...ledgerDelta("purchase", n),
    paymentId,
    actor: "system",
  });
}

/**
 * Bônus do cupom de criadora (§5.4.2): +N créditos junto com a primeira compra. No máximo um por loja
 * (índice único `credit_ledger_coupon_bonus_key`); se a loja já recebeu, não faz nada.
 */
export async function addCouponBonus(
  tx: Tx,
  storeId: string,
  payment: { couponCode: string | null; couponBonusCredits: number },
): Promise<LedgerMove | null> {
  if (!payment.couponCode || payment.couponBonusCredits <= 0) return null;
  await lockStore(tx, storeId);
  const [already] = await tx
    .select({ id: creditLedger.id })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.storeId, storeId),
        eq(creditLedger.kind, "coupon_bonus"),
      ),
    );
  if (already) return null;
  return move(tx, storeId, {
    kind: "coupon_bonus",
    ...ledgerDelta("coupon_bonus", payment.couponBonusCredits),
    reason: `Cupom ${payment.couponCode}`,
    actor: "system",
  });
}

/**
 * Créditos do mês grátis por convite (§5.4.4): +N ao começar. Quem chama garante um por loja (índice único
 * do convite) e promove a fila de espera na mesma transação.
 */
export function addTrialCredits(
  tx: Tx,
  storeId: string,
  n: number,
): Promise<LedgerMove> {
  assertPositive(n);
  return move(tx, storeId, {
    kind: "trial_credit",
    ...ledgerDelta("trial_credit", n),
    reason: "Convite de mês grátis",
    actor: "system",
  });
}

/** Fim do mês grátis sem assinatura (§5.4.4): sai o que sobrou dos créditos do convite. */
export function removeTrialCredits(
  tx: Tx,
  storeId: string,
  n: number,
): Promise<LedgerMove> {
  assertPositive(n);
  return move(tx, storeId, {
    kind: "trial_expired",
    ...ledgerDelta("trial_expired", n),
    reason: "Fim do mês grátis",
    actor: "system",
  });
}

/**
 * Ajuste manual do admin (+/−), motivo obrigatório. Nunca deixa o saldo abaixo do reservado.
 * Créditos adicionados promovem a fila de espera.
 */
export async function adjustCredits(
  storeId: string,
  delta: number,
  reason: string,
  actorUserId: string,
): Promise<LedgerMove> {
  if (!Number.isInteger(delta) || delta === 0)
    throw new OrdersError(
      "invalid_amount",
      "Informe um ajuste diferente de zero.",
    );
  if (reason.trim().length === 0)
    throw new OrdersError(
      "reason_required",
      "O motivo do ajuste é obrigatório.",
    );
  const { moved, jobs } = await getSystemDb().transaction(async (tx) => {
    const moved = await move(tx, storeId, {
      kind: "manual_adjustment",
      balanceDelta: delta,
      reservedDelta: 0,
      reason: reason.trim(),
      actor: actorUserId,
    });
    const jobs = delta > 0 ? (await promoteHeldOrders(tx, storeId)).jobs : [];
    if (moved.lowBalanceAlert)
      jobs.push(job("notify.seller", { storeId, kind: "low_balance" }));
    return { moved, jobs };
  });
  await dispatchJobs(jobs);
  return moved;
}

export async function getBalance(storeId: string): Promise<Balance> {
  return withStore(storeId, (tx) => getBalanceTx(tx, storeId));
}

export async function getBalanceTx(tx: Tx, storeId: string): Promise<Balance> {
  const [row] = await tx
    .select({ balance: stores.creditBalance, reserved: stores.creditReserved })
    .from(stores)
    .where(eq(stores.id, storeId));
  if (!row) throw new OrdersError("not_found", "Loja não encontrada.");
  return { ...row, available: availableCredits(row) };
}
