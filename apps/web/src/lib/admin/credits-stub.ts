// ⚠️ STUB LOCAL — remover na integração.
// O dono do extrato é o módulo de créditos (`@/lib/credits/ledger`, ver src/lib/credits/README.md):
//   adjustCredits(storeId, delta, reason, actorUserId)
// Esta cópia existe só porque o ledger ainda não está nesta branch. Mesma assinatura; na integração,
// troque o import em src/app/admin/lojas/[id]/actions.ts por "@/lib/credits/ledger" e apague este arquivo.
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { eq } from "drizzle-orm";
import { applyAdjustment, validateReason } from "./validation";

export class CreditAdjustmentError extends Error {}

export async function adjustCredits(
  storeId: string,
  delta: number,
  reason: string,
  actorUserId: string,
): Promise<{ balance: number; reserved: number }> {
  const reasonError = validateReason(reason.trim());
  if (reasonError) throw new CreditAdjustmentError(reasonError);

  return getSystemDb().transaction(async (tx) => {
    const [store] = await tx
      .select({
        balance: schema.stores.creditBalance,
        reserved: schema.stores.creditReserved,
      })
      .from(schema.stores)
      .where(eq(schema.stores.id, storeId))
      .for("update");
    if (!store) throw new CreditAdjustmentError("Loja não encontrada.");

    const next = applyAdjustment(store.balance, store.reserved, delta);
    if (!next.ok) throw new CreditAdjustmentError(next.error);

    await tx
      .update(schema.stores)
      .set({ creditBalance: next.balance })
      .where(eq(schema.stores.id, storeId));
    await tx.insert(schema.creditLedger).values({
      storeId,
      kind: "manual_adjustment",
      balanceDelta: delta,
      reservedDelta: 0,
      balanceAfter: next.balance,
      reservedAfter: next.reserved,
      reason: reason.trim(),
      actor: actorUserId,
    });
    return { balance: next.balance, reserved: next.reserved };
  });
}
