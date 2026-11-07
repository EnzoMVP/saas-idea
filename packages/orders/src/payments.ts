// Compra de pacotes de créditos (§5.4, §6.10). O provedor (Mercado Pago) fica em apps/web/src/lib/payments;
// aqui só o registro do pagamento e a liberação idempotente dos créditos.

import { getSystemDb, schema, withStore, withUser } from "@capaki/db";
import { findCreditPack } from "@capaki/domain";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  applyCheckoutOptIn,
  settleAutoRenewPayment,
} from "./auto-renew/settle";
import { OrdersError } from "./errors";
import { dispatchJobs, type QueuedJob } from "./jobs";
import { addPurchasedCredits } from "./ledger";
import { promoteHeldOrders } from "./transitions";

const { payments } = schema;

export type PaymentRow = typeof payments.$inferSelect;
export type PaymentStatus = PaymentRow["status"];

/** Cria o pagamento pendente do pacote escolhido. O id vira o `external_reference` no provedor. */
export async function createPendingPayment(
  storeId: string,
  packKey: string,
  /** "Renovar automaticamente" marcado no checkout (só conta na primeira compra, §5.5). */
  autoRenewOptIn = false,
): Promise<PaymentRow> {
  const pack = findCreditPack(packKey);
  if (!pack)
    throw new OrdersError("invalid_input", "Pacote de créditos inválido.");
  return withStore(storeId, async (tx) => {
    const [row] = await tx
      .insert(payments)
      .values({
        storeId,
        packKey: pack.key,
        credits: pack.credits,
        amountCents: pack.priceCents,
        autoRenewOptIn,
      })
      .returning();
    if (!row) throw new Error("falha ao criar pagamento");
    return row;
  });
}

/**
 * Primeira compra, antes de existir a loja (§5.4.1): o pagamento fica com a usuária (`store_id` nulo)
 * e só vira crédito quando ela cria a loja (`createStoreFromPurchase`).
 */
export async function createUserPendingPayment(
  userId: string,
  packKey: string,
  autoRenewOptIn = false,
): Promise<PaymentRow> {
  const pack = findCreditPack(packKey);
  if (!pack)
    throw new OrdersError("invalid_input", "Pacote de créditos inválido.");
  return withUser(userId, async (tx) => {
    const [row] = await tx
      .insert(payments)
      .values({
        storeId: null,
        userId,
        packKey: pack.key,
        credits: pack.credits,
        amountCents: pack.priceCents,
        autoRenewOptIn,
      })
      .returning();
    if (!row) throw new Error("falha ao criar pagamento");
    return row;
  });
}

/** Grava o id da order no provedor de um pagamento sem loja. */
export async function setUserPaymentPreference(
  userId: string,
  paymentId: string,
  providerPreferenceId: string,
): Promise<void> {
  await withUser(userId, (tx) =>
    tx
      .update(payments)
      .set({ providerPreferenceId })
      .where(eq(payments.id, paymentId)),
  );
}

/** Pagamentos da usuária ainda sem loja, do mais novo ao mais antigo. */
export async function listUnclaimedPayments(
  userId: string,
): Promise<PaymentRow[]> {
  return withUser(userId, (tx) =>
    tx
      .select()
      .from(payments)
      .where(and(isNull(payments.storeId), eq(payments.userId, userId)))
      .orderBy(desc(payments.createdAt)),
  );
}

/** Um pagamento da usuária ainda sem loja (tela de retorno do checkout antes da loja). */
export async function getUnclaimedPayment(
  userId: string,
  paymentId: string,
): Promise<PaymentRow | null> {
  const [row] = await withUser(userId, (tx) =>
    tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.id, paymentId),
          isNull(payments.storeId),
          eq(payments.userId, userId),
        ),
      ),
  );
  return row ?? null;
}

export async function setPaymentPreference(
  storeId: string,
  paymentId: string,
  providerPreferenceId: string,
): Promise<void> {
  await withStore(storeId, (tx) =>
    tx
      .update(payments)
      .set({ providerPreferenceId })
      .where(eq(payments.id, paymentId)),
  );
}

export interface ProviderPaymentUpdate {
  /** Nosso id (external_reference). */
  paymentId: string;
  status: PaymentStatus;
  /** id do pagamento/pedido no provedor. */
  providerPaymentId: string | null;
  /** Valor confirmado pelo provedor (centavos). */
  paidAmountCents: number | null;
  raw?: unknown;
  now?: Date;
}

export interface PaymentUpdateResult {
  payment: PaymentRow;
  /** Créditos liberados AGORA (falso se já tinham sido liberados antes: idempotente). */
  credited: boolean;
  /**
   * Compra antes da loja aprovada: os créditos entram quando a loja for criada (§5.4.1).
   * Sempre falso para pagamento com loja.
   */
  awaitingStore?: boolean;
  promotedOrderIds: string[];
}

/**
 * Aplica o status informado pelo provedor. Aprovado → credita o pacote uma única vez e promove a
 * fila de espera, tudo numa transação com o pagamento travado.
 */
export async function applyPaymentUpdate(
  update: ProviderPaymentUpdate,
): Promise<PaymentUpdateResult> {
  const { result, jobs } = await getSystemDb().transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, update.paymentId))
      .for("update");
    if (!payment)
      throw new OrdersError("not_found", "Pagamento não encontrado.");
    const jobs: QueuedJob[] = [];

    if (payment.status === "approved") {
      // Já creditado. Só registramos estorno (créditos não são retirados automaticamente).
      if (update.status === "refunded") {
        const [row] = await tx
          .update(payments)
          .set({ status: "refunded", raw: update.raw ?? payment.raw })
          .where(eq(payments.id, payment.id))
          .returning();
        return {
          result: {
            payment: row ?? payment,
            credited: false,
            promotedOrderIds: [],
          },
          jobs,
        };
      }
      // Repetição (webhook duplicado, conciliação): garante o ciclo da renovação encerrado.
      jobs.push(
        ...(await settleAutoRenewPayment(
          tx,
          payment,
          update.now ?? new Date(),
        )),
      );
      return {
        result: { payment, credited: false, promotedOrderIds: [] },
        jobs,
      };
    }

    if (update.status !== "approved") {
      const [row] = await tx
        .update(payments)
        .set({
          status: update.status,
          providerPaymentId:
            update.providerPaymentId ?? payment.providerPaymentId,
          raw: update.raw ?? payment.raw,
        })
        .where(eq(payments.id, payment.id))
        .returning();
      // Renovação recusada/cancelada: encerra o ciclo e desliga a renovação.
      jobs.push(
        ...(await settleAutoRenewPayment(
          tx,
          row ?? payment,
          update.now ?? new Date(),
        )),
      );
      return {
        result: {
          payment: row ?? payment,
          credited: false,
          promotedOrderIds: [],
        },
        jobs,
      };
    }

    if (
      update.paidAmountCents !== null &&
      update.paidAmountCents < payment.amountCents
    )
      throw new OrdersError(
        "invalid_amount",
        `Valor pago (${update.paidAmountCents}) menor que o do pacote (${payment.amountCents}).`,
      );

    const now = update.now ?? new Date();
    const [row] = await tx
      .update(payments)
      .set({
        status: "approved",
        approvedAt: now,
        providerPaymentId:
          update.providerPaymentId ?? payment.providerPaymentId,
        raw: update.raw ?? payment.raw,
      })
      .where(eq(payments.id, payment.id))
      .returning();
    // Compra antes da loja (§5.4.1): fica aprovada e "não usada"; vira crédito ao criar a loja.
    if (!payment.storeId)
      return {
        result: {
          payment: row ?? payment,
          credited: false,
          awaitingStore: true,
          promotedOrderIds: [],
        },
        jobs,
      };
    await addPurchasedCredits(tx, payment.storeId, payment.id, payment.credits);
    const promoted = await promoteHeldOrders(tx, payment.storeId, now);
    jobs.push(...promoted.jobs);
    const approvedRow = row ?? { ...payment, status: "approved" as const };
    await applyCheckoutOptIn(tx, approvedRow);
    jobs.push(...(await settleAutoRenewPayment(tx, approvedRow, now)));
    return {
      result: {
        payment: row ?? payment,
        credited: true,
        promotedOrderIds: promoted.promotedOrderIds,
      },
      jobs,
    };
  });
  await dispatchJobs(jobs);
  return result;
}

/** Para a tela de retorno do checkout: status atual de um pagamento da loja. */
export async function getPayment(
  storeId: string,
  paymentId: string,
): Promise<PaymentRow | null> {
  const [row] = await withStore(storeId, (tx) =>
    tx.select().from(payments).where(eq(payments.id, paymentId)),
  );
  return row ?? null;
}
