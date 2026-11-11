// Compra de pacotes de créditos (§5.4, §6.10). O provedor (Mercado Pago) fica em apps/web/src/lib/payments;
// aqui só o registro do pagamento e a liberação idempotente dos créditos.

import { getSystemDb, schema, withStore, withUser } from "@capaki/db";
import {
  COUPON_ERROR_MESSAGES,
  type CouponCheck,
  checkCreatorCoupon,
  findCreditPack,
  normalizeCouponCode,
} from "@capaki/domain";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  applySubscriptionPayment,
  settleAutoRenewPayment,
} from "./auto-renew/settle";
import { OrdersError } from "./errors";
import { dispatchJobs, type QueuedJob } from "./jobs";
import { addCouponBonus, addPurchasedCredits } from "./ledger";
import { promoteHeldOrders } from "./transitions";

const { payments } = schema;

export type PaymentRow = typeof payments.$inferSelect;
export type PaymentStatus = PaymentRow["status"];

/**
 * Créditos avulsos (§5.4): cria o pagamento pendente do pacote escolhido, pago uma vez só no Checkout Pro.
 * O id vira o `external_reference` no provedor.
 */
export async function createPendingPayment(
  storeId: string,
  packKey: string,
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

/**
 * Primeira assinatura, antes de existir a loja (§5.4.1): pagamento da usuária (`store_id` nulo) do plano
 * escolhido, com o cartão já cadastrado no Mercado Pago (a cobrança sai em seguida, no cartão salvo).
 */
export async function createUserSubscriptionPayment(
  userId: string,
  packKey: string,
  card: {
    providerCustomerId: string;
    providerPaymentProfileId: string;
    cardBrand: string;
    cardLast4: string;
  },
  /** Cupom de criadora digitado (vazio = sem cupom). */
  couponRaw: string | null = null,
): Promise<PaymentRow> {
  const pack = findCreditPack(packKey);
  if (!pack)
    throw new OrdersError("invalid_input", "Pacote de créditos inválido.");
  let coupon: { code: string; bonusCredits: number } | null = null;
  if (couponRaw?.trim()) {
    const check = await checkCouponForUser(userId, couponRaw);
    if (!check.ok) throw new OrdersError("invalid_coupon", check.message);
    coupon = check;
  }
  return withUser(userId, async (tx) => {
    const [row] = await tx
      .insert(payments)
      .values({
        storeId: null,
        userId,
        packKey: pack.key,
        credits: pack.credits,
        amountCents: pack.priceCents,
        source: "subscription",
        ...card,
        couponCode: coupon?.code ?? null,
        couponBonusCredits: coupon?.bonusCredits ?? 0,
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
    // Primeira compra com cupom aprovada depois de a loja existir: o bônus entra junto (uma vez por loja).
    await addCouponBonus(tx, payment.storeId, payment);
    const promoted = await promoteHeldOrders(tx, payment.storeId, now);
    jobs.push(...promoted.jobs);
    const approvedRow = row ?? {
      ...payment,
      status: "approved" as const,
      approvedAt: now,
    };
    await applySubscriptionPayment(tx, approvedRow, now);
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
