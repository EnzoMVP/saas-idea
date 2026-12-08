// Criação da loja depois do primeiro mês pago (spec §5.4.1). Numa transação só:
// trava os pagamentos sem loja da usuária → confere que há um aprovado → cria a loja → passa todos os
// pagamentos sem loja e a assinatura para ela → credita cada aprovado (um lançamento `purchase` por
// pagamento). Pendentes passam para a loja e são creditados pelo webhook.
// Sem pagamento, um convite de mês grátis aberto (§5.4.4) também libera: a loja nasce sem créditos e fica ligada ao
// convite; o mês grátis começa quando ela ficar pronta (`startTrialIfReady`).

import { schema, withUser } from "@capaki/db";
import { storeCreationGate } from "@capaki/domain";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { OrdersError } from "./errors";
import { addCouponBonus, addPurchasedCredits } from "./ledger";
import { claimUserSubscription } from "./subscription";
import { lockOpenTrialInvite } from "./trial";

const { stores, payments, trialInvites } = schema;

type StoreInsert = typeof stores.$inferInsert;

export interface CreateStoreFromPurchaseInput {
  userId: string;
  /** id da loja nova (gerado por quem chama). */
  storeId: string;
  store: Omit<StoreInsert, "id" | "ownerUserId">;
}

export interface CreateStoreFromPurchaseResult {
  storeId: string;
  /** Créditos que entraram na loja agora (soma dos pagamentos aprovados). */
  credits: number;
  /** Pagamentos passados para a loja (aprovados + ainda pendentes/recusados, para o histórico). */
  claimedPaymentIds: string[];
}

export async function createStoreFromPurchase(
  input: CreateStoreFromPurchaseInput,
): Promise<CreateStoreFromPurchaseResult> {
  const { userId, storeId } = input;
  return withUser(
    userId,
    async (tx) => {
      // Trava: um webhook simultâneo espera (ou é esperado) e nunca credita duas vezes.
      const unclaimed = await tx
        .select()
        .from(payments)
        .where(and(isNull(payments.storeId), eq(payments.userId, userId)))
        .orderBy(asc(payments.createdAt))
        .for("update");
      const gate = storeCreationGate(unclaimed);
      const invite =
        gate.state === "ready"
          ? null
          : await lockOpenTrialInvite(tx, userId, new Date());
      if (gate.state !== "ready" && !invite)
        throw new OrdersError(
          "payment_required",
          gate.state === "pending"
            ? "Seu pagamento ainda não foi confirmado. Assim que ele for aprovado, você cria a loja."
            : "Para criar a loja, assine um plano primeiro.",
        );

      try {
        await tx.insert(stores).values({
          ...input.store,
          id: storeId,
          ownerUserId: userId,
        });
      } catch (err) {
        const constraint = uniqueViolation(err);
        if (constraint === "stores_owner_key")
          throw new OrdersError("store_exists", "Você já tem uma loja.");
        if (constraint === "stores_slug_key")
          throw new OrdersError(
            "invalid_input",
            "Este link acabou de ser usado. Tente outro.",
          );
        throw err;
      }
      if (invite)
        await tx
          .update(trialInvites)
          .set({ storeId, updatedAt: new Date() })
          .where(eq(trialInvites.id, invite.id));
      const ids = unclaimed.map((p) => p.id);
      await tx
        .update(payments)
        .set({ storeId })
        .where(and(inArray(payments.id, ids), isNull(payments.storeId)));
      await claimUserSubscription(tx, userId, storeId);

      let credits = 0;
      for (const p of unclaimed) {
        if (p.status !== "approved") continue;
        await addPurchasedCredits(tx, storeId, p.id, p.credits);
        credits += p.credits;
      }
      // Cupom de criadora (§5.4.2): um bônus só, o do primeiro aprovado com cupom (a lista vem em ordem).
      const withCoupon = unclaimed.find(
        (p) => p.status === "approved" && p.couponBonusCredits > 0,
      );
      if (withCoupon && (await addCouponBonus(tx, storeId, withCoupon)))
        credits += withCoupon.couponBonusCredits;
      return { storeId, credits, claimedPaymentIds: ids };
    },
    { storeId },
  );
}

/** Nome da restrição única violada (postgres 23505), olhando também a causa (drizzle embrulha o erro). */
function uniqueViolation(err: unknown): string | null {
  for (
    let e = err as Record<string, unknown> | undefined, i = 0;
    e && i < 3;
    i++
  ) {
    if (e.code === "23505")
      return typeof e.constraint_name === "string" ? e.constraint_name : "";
    e = e.cause as Record<string, unknown> | undefined;
  }
  return null;
}
