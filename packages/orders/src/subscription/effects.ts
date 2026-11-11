// Chamadas ao Mercado Pago depois do commit (./settle decide; aqui executa). Falha não desfaz nada:
// fica marcada (`amount_sync_pending`) e a conciliação do worker repete.

import { getSystemDb, schema } from "@capaki/db";
import { and, eq } from "drizzle-orm";
import { subscriptionProviderEnabled, updatePreapproval } from "./provider";
import type { SubscriptionEffects } from "./settle";

const { subscriptions } = schema;

export async function runSubscriptionEffects(
  effects: SubscriptionEffects,
): Promise<void> {
  if (effects.cancelPreapprovalId && subscriptionProviderEnabled()) {
    try {
      await updatePreapproval(effects.cancelPreapprovalId, {
        status: "cancelled",
      });
    } catch (err) {
      console.error(
        `[assinatura] falha ao cancelar ${effects.cancelPreapprovalId} no Mercado Pago`,
        err,
      );
    }
  }
  if (effects.syncAmountSubscriptionId)
    await syncSubscriptionAmount(effects.syncAmountSubscriptionId);
}

/** Leva o valor mensal (`price_cents`) para a assinatura no Mercado Pago. true = em dia. */
export async function syncSubscriptionAmount(
  subscriptionId: string,
): Promise<boolean> {
  const db = getSystemDb();
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId));
  if (!sub?.amountSyncPending) return true;
  if (sub.status === "cancelled" || !sub.mpPreapprovalId) {
    await db
      .update(subscriptions)
      .set({ amountSyncPending: false })
      .where(eq(subscriptions.id, sub.id));
    return true;
  }
  if (subscriptionProviderEnabled()) {
    try {
      await updatePreapproval(sub.mpPreapprovalId, {
        amountCents: sub.priceCents,
      });
    } catch (err) {
      console.error(
        `[assinatura] falha ao atualizar o valor de ${sub.id} no Mercado Pago (o worker repete)`,
        err,
      );
      return false;
    }
  }
  await db
    .update(subscriptions)
    .set({ amountSyncPending: false, updatedAt: new Date() })
    // Só se o valor não mudou de novo nesse meio-tempo.
    .where(
      and(
        eq(subscriptions.id, sub.id),
        eq(subscriptions.priceCents, sub.priceCents),
      ),
    );
  return true;
}
