// Efeito de uma cobrança na assinatura (§5.5), na mesma transação que credita o pagamento.
// Não importa ../payments (evita ciclo): recebe o pagamento antes e depois da mudança.

import { schema, type Tx } from "@capaki/db";
import {
  findCreditPack,
  type SubscriptionStatus,
  subscriptionAfterCharge,
} from "@capaki/domain";
import { and, eq, ne } from "drizzle-orm";
import { job, type QueuedJob } from "../jobs";

const { subscriptions, payments } = schema;

type PaymentRow = typeof payments.$inferSelect;
export type SubscriptionRow = typeof subscriptions.$inferSelect;

/** Chamadas ao Mercado Pago que só podem sair depois do commit. */
export interface SubscriptionEffects {
  /** Primeira cobrança recusada antes da loja: cancela a assinatura no Mercado Pago (não tenta de novo). */
  cancelPreapprovalId?: string;
  /** Upgrade aprovado: atualizar o valor mensal no Mercado Pago. */
  syncAmountSubscriptionId?: string;
}

export interface SettleResult {
  jobs: QueuedJob[];
  effects: SubscriptionEffects;
}

const NONE: SettleResult = { jobs: [], effects: {} };

/**
 * Depois de mudar o status de um pagamento ligado a uma assinatura:
 * - cobrança mensal aprovada → assinatura ativa até a próxima cobrança, no plano cobrado; aviso;
 * - cobrança mensal recusada/estornada → em atraso (o Mercado Pago tenta de novo) e aviso; se era a
 *   primeira cobrança, ainda sem loja, a assinatura é cancelada e a pessoa tenta com outro cartão;
 * - diferença do upgrade aprovada → o plano novo vale já (o valor mensal é atualizado no Mercado Pago).
 */
export async function settleSubscriptionPayment(
  tx: Tx,
  before: PaymentRow,
  after: PaymentRow,
  now: Date,
  nextPaymentDate: Date | null = null,
): Promise<SettleResult> {
  if (!after.subscriptionId || before.status === after.status) return NONE;
  const [sub] = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, after.subscriptionId))
    .for("update");
  if (!sub) return NONE;
  const jobs: QueuedJob[] = [];
  const effects: SubscriptionEffects = {};

  if (after.source === "upgrade") {
    if (after.status !== "approved" || !after.upgradeToPackKey) return NONE;
    const pack = findCreditPack(after.upgradeToPackKey);
    if (!pack) return NONE;
    await tx
      .update(subscriptions)
      .set({
        packKey: pack.key,
        nextPackKey: null,
        priceCents: pack.priceCents,
        amountSyncPending: true,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, sub.id));
    effects.syncAmountSubscriptionId = sub.id;
    return { jobs, effects };
  }

  if (after.source !== "subscription") return NONE;
  const next = subscriptionAfterCharge({
    status: sub.status,
    charge: after.status,
    paidAt: after.approvedAt ?? now,
    nextPaymentDate,
  });
  if (!next) return NONE;

  if (after.status === "approved") {
    // O plano desta cobrança vira o plano atual (um downgrade agendado passa a valer aqui).
    const charged = findCreditPack(after.packKey);
    await tx
      .update(subscriptions)
      .set({
        status: next.status,
        currentPeriodEnd: next.periodEnd ?? sub.currentPeriodEnd,
        ...(charged && sub.status !== "cancelled"
          ? {
              packKey: charged.key,
              nextPackKey:
                sub.nextPackKey === charged.key ? null : sub.nextPackKey,
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(subscriptions.id, sub.id));
    if (after.storeId)
      jobs.push(notify(after.storeId, "subscription_paid", after.id));
    return { jobs, effects };
  }

  // Recusada/estornada. Primeira cobrança, ainda sem loja e sem nenhuma aprovada: cancela.
  const firstCharge =
    !sub.storeId &&
    !sub.currentPeriodEnd &&
    !(await hasApprovedCharge(tx, sub.id, after.id));
  if (firstCharge && after.status === "rejected") {
    await tx
      .update(subscriptions)
      .set({
        status: "cancelled" satisfies SubscriptionStatus,
        cancelReason: "first_charge_failed",
        cancelledAt: now,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, sub.id));
    if (sub.mpPreapprovalId) effects.cancelPreapprovalId = sub.mpPreapprovalId;
    return { jobs, effects };
  }
  await tx
    .update(subscriptions)
    .set({ status: next.status, updatedAt: now })
    .where(eq(subscriptions.id, sub.id));
  if (after.storeId)
    jobs.push(notify(after.storeId, "subscription_failed", after.id));
  return { jobs, effects };
}

async function hasApprovedCharge(
  tx: Tx,
  subscriptionId: string,
  exceptPaymentId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.subscriptionId, subscriptionId),
        eq(payments.status, "approved"),
        ne(payments.id, exceptPaymentId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

function notify(
  storeId: string,
  kind: "subscription_paid" | "subscription_failed",
  paymentId: string,
): QueuedJob {
  return job("notify.seller", { storeId, kind, paymentId });
}
