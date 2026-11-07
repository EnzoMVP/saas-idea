// Efeitos da renovação automática dentro da transação do pagamento (`applyPaymentUpdate`).
// Arquivo separado para não criar ciclo de import com payments.ts.

import { schema, type Tx } from "@capaki/db";
import {
  autoRenewCycleOutcome,
  canTransitionAutoRenewCycle,
} from "@capaki/domain";
import { eq } from "drizzle-orm";
import { job, type QueuedJob } from "../jobs";

const { autoRenewSettings, autoRenewCycles, payments } = schema;

type PaymentRow = typeof payments.$inferSelect;

/**
 * Primeira compra aprovada com "Renovar automaticamente" marcado: liga a renovação com o pacote
 * comprado. Se a vendedora já mexeu na configuração, a escolha dela prevalece.
 * Chamado por `applyPaymentUpdate` na mesma transação.
 */
export async function applyCheckoutOptIn(
  tx: Tx,
  payment: PaymentRow,
): Promise<void> {
  // Compra antes da loja: aplicada quando a loja é criada (`createStoreFromPurchase`).
  if (
    payment.source !== "checkout" ||
    !payment.autoRenewOptIn ||
    !payment.storeId
  )
    return;
  await tx
    .insert(autoRenewSettings)
    .values({
      storeId: payment.storeId,
      enabled: true,
      packKey: payment.packKey,
    })
    .onConflictDoNothing();
}

/**
 * Pagamento de renovação resolvido: encerra o ciclo (sucesso ou falha). Falha desliga a renovação
 * (nada de cobrar de novo sozinho) até a vendedora religar ou trocar o cartão.
 * Chamado por `applyPaymentUpdate` na mesma transação.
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
  return [
    job("notify.seller", {
      storeId,
      kind:
        outcome === "succeeded" ? "auto_renew_succeeded" : "auto_renew_failed",
      autoRenewCycleId: cycle.id,
    }),
  ];
}
