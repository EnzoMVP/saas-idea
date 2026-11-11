// Efeitos do plano mensal dentro da transação do pagamento (`applyPaymentUpdate`).
// Arquivo separado para não criar ciclo de import com payments.ts.

import { schema, type Tx } from "@capaki/db";
import {
  autoRenewCycleOutcome,
  canTransitionAutoRenewCycle,
  periodEndAfterCharge,
} from "@capaki/domain";
import { and, eq } from "drizzle-orm";
import { job, type QueuedJob } from "../jobs";

const { autoRenewSettings, autoRenewCycles, payments } = schema;

type PaymentRow = typeof payments.$inferSelect;

/** Cartão gravado no pagamento da primeira assinatura (antes da loja). */
export function paymentCard(payment: PaymentRow): {
  providerCustomerId: string;
  providerPaymentProfileId: string;
  cardBrand: string | null;
  cardLast4: string | null;
} | null {
  if (!payment.providerCustomerId || !payment.providerPaymentProfileId)
    return null;
  return {
    providerCustomerId: payment.providerCustomerId,
    providerPaymentProfileId: payment.providerPaymentProfileId,
    cardBrand: payment.cardBrand,
    cardLast4: payment.cardLast4,
  };
}

/**
 * Plano cobrado na hora e aprovado (primeira assinatura, troca para um plano maior, reativação depois do
 * vencimento): o plano fica ativo com este pacote e o mês recomeça agora. Aviso de mensalidade já dado
 * deixa de valer (o vencimento mudou). Chamado por `applyPaymentUpdate` e pela criação da loja, na mesma
 * transação.
 */
export async function applySubscriptionPayment(
  tx: Tx,
  payment: PaymentRow,
  now: Date,
): Promise<void> {
  if (
    payment.source !== "subscription" ||
    !payment.storeId ||
    payment.status !== "approved"
  )
    return;
  const paidAt = payment.approvedAt ?? now;
  const periodEnd = periodEndAfterCharge({
    kind: "start",
    previousPeriodEnd: null,
    paidAt,
  });
  const card = paymentCard(payment);
  await tx
    .insert(autoRenewSettings)
    .values({
      storeId: payment.storeId,
      enabled: true,
      packKey: payment.packKey,
      currentPeriodEnd: periodEnd,
      disabledReason: null,
      ...(card ?? {}),
    })
    .onConflictDoUpdate({
      target: autoRenewSettings.storeId,
      set: {
        enabled: true,
        packKey: payment.packKey,
        currentPeriodEnd: periodEnd,
        disabledReason: null,
        ...(card ?? {}),
        updatedAt: now,
      },
    });
  await tx
    .update(autoRenewCycles)
    .set({ status: "skipped", outcomeReason: "plan_changed", finishedAt: now })
    .where(
      and(
        eq(autoRenewCycles.storeId, payment.storeId),
        eq(autoRenewCycles.status, "notified"),
      ),
    );
}

/**
 * Mensalidade resolvida: encerra o ciclo. Aprovada → o vencimento passa para o mês seguinte. Recusada →
 * o plano para (nada de cobrar de novo sozinho) até a vendedora trocar o cartão e reativar; a loja segue
 * no ar com os créditos que sobraram. Chamado por `applyPaymentUpdate` na mesma transação.
 */
export async function settleAutoRenewPayment(
  tx: Tx,
  payment: PaymentRow,
  now: Date,
): Promise<QueuedJob[]> {
  if (payment.source !== "auto_renewal" || !payment.storeId) return [];
  const storeId = payment.storeId;
  const outcome = autoRenewCycleOutcome(payment.status);
  if (!outcome) return [];
  const [cycle] = await tx
    .select()
    .from(autoRenewCycles)
    .where(eq(autoRenewCycles.paymentId, payment.id))
    .for("update");
  if (!cycle || !canTransitionAutoRenewCycle(cycle.status, outcome)) return [];
  const detail =
    outcome === "failed"
      ? (((payment.raw as { status_detail?: string } | null)?.status_detail ??
          payment.status) as string)
      : null;
  await tx
    .update(autoRenewCycles)
    .set({ status: outcome, finishedAt: now, outcomeReason: detail })
    .where(eq(autoRenewCycles.id, cycle.id));
  if (outcome === "failed")
    await tx
      .update(autoRenewSettings)
      .set({ enabled: false, disabledReason: "charge_failed", updatedAt: now })
      .where(eq(autoRenewSettings.storeId, storeId));
  else {
    const [settings] = await tx
      .select({ currentPeriodEnd: autoRenewSettings.currentPeriodEnd })
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId))
      .for("update");
    await tx
      .update(autoRenewSettings)
      .set({
        currentPeriodEnd: periodEndAfterCharge({
          kind: "renewal",
          previousPeriodEnd: settings?.currentPeriodEnd ?? null,
          paidAt: payment.approvedAt ?? now,
        }),
        updatedAt: now,
      })
      .where(eq(autoRenewSettings.storeId, storeId));
  }
  return [
    job("notify.seller", {
      storeId,
      kind:
        outcome === "succeeded" ? "auto_renew_succeeded" : "auto_renew_failed",
      autoRenewCycleId: cycle.id,
    }),
  ];
}
