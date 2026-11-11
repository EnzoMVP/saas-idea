// Pagamentos (§5.4, §5.5): cada cobrança da assinatura mensal e cada diferença paga ao subir de plano.
// Aqui só o registro do pagamento e a liberação idempotente dos créditos; o Mercado Pago fica em
// ./subscription.

import { getSystemDb, schema, type Tx, withStore, withUser } from "@capaki/db";
import {
  COUPON_ERROR_MESSAGES,
  type CouponCheck,
  checkCreatorCoupon,
  normalizeCouponCode,
} from "@capaki/domain";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { OrdersError } from "./errors";
import { dispatchJobs, type QueuedJob } from "./jobs";
import { addCouponBonus, addPurchasedCredits } from "./ledger";
import { runSubscriptionEffects } from "./subscription/effects";
import {
  type SubscriptionEffects,
  settleSubscriptionPayment,
} from "./subscription/settle";
import { promoteHeldOrders } from "./transitions";

const { payments } = schema;

export type PaymentRow = typeof payments.$inferSelect;
export type PaymentStatus = PaymentRow["status"];

/** Cupom válido para esta pessoa, com o nome da criadora (para a tela mostrar). */
export type UserCouponCheck =
  | (Extract<CouponCheck, { ok: true }> & { creatorName: string })
  | { ok: false; message: string };

/**
 * Confere o cupom de criadora para a primeira compra da pessoa (§5.4.2): cadastrado, ativo e nenhuma
 * compra aprovada antes (com ou sem loja). Conexão de sistema: cupons e pagamentos de outras lojas não
 * são visíveis pelo papel de runtime.
 */
export async function checkCouponForUser(
  userId: string,
  raw: string,
): Promise<UserCouponCheck> {
  const db = getSystemDb();
  const code = normalizeCouponCode(raw);
  const [coupon] = await db
    .select()
    .from(schema.creatorCoupons)
    .where(eq(schema.creatorCoupons.code, code));
  const [owned] = await db
    .select({ id: schema.stores.id })
    .from(schema.stores)
    .where(eq(schema.stores.ownerUserId, userId));
  const [paid] = owned
    ? [owned]
    : await db
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.userId, userId),
            inArray(payments.status, ["approved", "refunded"]),
          ),
        )
        .limit(1);
  const check = checkCreatorCoupon({
    raw,
    coupon: coupon ?? null,
    hasPreviousPurchase: !!paid,
  });
  if (!check.ok)
    return { ok: false, message: COUPON_ERROR_MESSAGES[check.reason] };
  return { ...check, creatorName: coupon?.creatorName ?? "" };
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
  /** Cobrança da assinatura: próxima cobrança informada pelo Mercado Pago (fim do mês pago). */
  nextPaymentDate?: Date | null;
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
 * Aplica o status informado pelo provedor. Aprovado → credita uma única vez e promove a fila de
 * espera, tudo numa transação com o pagamento travado. Cobranças da assinatura atualizam a assinatura
 * na mesma transação (./subscription/settle).
 */
export async function applyPaymentUpdate(
  update: ProviderPaymentUpdate,
): Promise<PaymentUpdateResult> {
  const { result, jobs, effects } = await getSystemDb().transaction((tx) =>
    applyPaymentUpdateTx(tx, update),
  );
  await dispatchJobs(jobs);
  await runSubscriptionEffects(effects);
  return result;
}

export interface PaymentUpdateTxResult {
  result: PaymentUpdateResult;
  jobs: QueuedJob[];
  effects: SubscriptionEffects;
}

/** O mesmo que `applyPaymentUpdate`, dentro de uma transação aberta (quem chama despacha jobs/efeitos). */
export async function applyPaymentUpdateTx(
  tx: Tx,
  update: ProviderPaymentUpdate,
): Promise<PaymentUpdateTxResult> {
  {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, update.paymentId))
      .for("update");
    if (!payment)
      throw new OrdersError("not_found", "Pagamento não encontrado.");
    const jobs: QueuedJob[] = [];
    const now = update.now ?? new Date();
    const settle = async (after: PaymentRow) => {
      const r = await settleSubscriptionPayment(
        tx,
        payment,
        after,
        now,
        update.nextPaymentDate ?? null,
      );
      jobs.push(...r.jobs);
      return r.effects;
    };

    if (payment.status === "approved") {
      // Já creditado. Só registramos estorno (créditos não são retirados automaticamente).
      if (update.status === "refunded") {
        const [row] = await tx
          .update(payments)
          .set({ status: "refunded", raw: update.raw ?? payment.raw })
          .where(eq(payments.id, payment.id))
          .returning();
        const effects = await settle(row ?? payment);
        return {
          result: {
            payment: row ?? payment,
            credited: false,
            promotedOrderIds: [],
          },
          jobs,
          effects,
        };
      }
      // Repetição (webhook duplicado, conciliação): nada muda.
      return {
        result: { payment, credited: false, promotedOrderIds: [] },
        jobs,
        effects: {},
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
      // Cobrança da assinatura recusada: assinatura em atraso (ou cancelada, se era a primeira).
      const effects = await settle(row ?? payment);
      return {
        result: {
          payment: row ?? payment,
          credited: false,
          promotedOrderIds: [],
        },
        jobs,
        effects,
      };
    }

    if (
      update.paidAmountCents !== null &&
      update.paidAmountCents < payment.amountCents
    )
      throw new OrdersError(
        "invalid_amount",
        `Valor pago (${update.paidAmountCents}) menor que o cobrado (${payment.amountCents}).`,
      );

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
    const approvedRow: PaymentRow = row ?? {
      ...payment,
      status: "approved",
      approvedAt: now,
    };
    const effects = await settle(approvedRow);
    // Primeira cobrança antes da loja (§5.4.1): fica aprovada e "não usada"; vira crédito ao criar a loja.
    if (!payment.storeId)
      return {
        result: {
          payment: approvedRow,
          credited: false,
          awaitingStore: true,
          promotedOrderIds: [],
        },
        jobs,
        effects,
      };
    await addPurchasedCredits(tx, payment.storeId, payment.id, payment.credits);
    // Primeira compra com cupom aprovada depois de a loja existir: o bônus entra junto (uma vez por loja).
    await addCouponBonus(tx, payment.storeId, payment);
    const promoted = await promoteHeldOrders(tx, payment.storeId, now);
    jobs.push(...promoted.jobs);
    return {
      result: {
        payment: approvedRow,
        credited: true,
        promotedOrderIds: promoted.promotedOrderIds,
      },
      jobs,
      effects,
    };
  }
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
