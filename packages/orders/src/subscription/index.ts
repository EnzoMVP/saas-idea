// Assinatura mensal (§5.5): assinar, receber as cobranças do Mercado Pago, trocar de plano, trocar o
// cartão, cancelar, assinar de novo e conciliar. Quem cobra todo mês é o Mercado Pago (`/preapproval`);
// aqui cada cobrança aprovada vira crédito pelo mesmo caminho de qualquer pagamento (../payments).
//
// Sem MERCADOPAGO_ACCESS_TOKEN (desenvolvimento) tudo é simulado: a assinatura é aceita e a primeira
// cobrança aprovada na hora; o token "simulado-recusado" simula um cartão recusado.

import { randomUUID } from "node:crypto";
import { getSystemDb, schema, withStore, withUser } from "@capaki/db";
import {
  type CreditPack,
  findCreditPack,
  LIVE_SUBSCRIPTION_STATUSES,
  mapInvoiceStatus,
  mapPaymentStatus,
  mapPreapprovalStatus,
  packForAmount,
  planChangeKind,
  quoteUpgrade,
  type UpgradeQuote,
  winbackIntroPriceCents,
} from "@capaki/domain";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { OrdersError } from "../errors";
import { dispatchJobs } from "../jobs";
import {
  applyPaymentUpdate,
  applyPaymentUpdateTx,
  checkCouponForUser,
  type PaymentUpdateResult,
} from "../payments";
import { winbackOfferForUser } from "../winback";
import { runSubscriptionEffects, syncSubscriptionAmount } from "./effects";
import {
  createCardPayment,
  createPreapproval,
  findCardPaymentByReference,
  findPreapprovalByReference,
  getCardPayment,
  getInvoice,
  getPreapproval,
  isProviderAuthError,
  isProviderRefusal,
  type ProviderCardPayment,
  ProviderError,
  type ProviderInvoice,
  type ProviderPreapproval,
  searchInvoices,
  subscriptionProviderEnabled,
  subscriptionSimulationEnabled,
  updatePreapproval,
} from "./provider";
import type { SubscriptionRow } from "./settle";

export {
  isProviderAuthError,
  isProviderRefusal,
  ProviderError,
  subscriptionProviderEnabled,
  subscriptionSimulationEnabled,
} from "./provider";
export type { SubscriptionRow } from "./settle";
export { syncSubscriptionAmount };

const { subscriptions, payments, stores, webhookEvents } = schema;

/** Token do cartão de teste que simula recusa (só em simulação). */
export const SIMULATED_REFUSED_TOKEN = "simulado-recusado";

/** Cartão vindo do Card Payment Brick: o token é de uso único e não é guardado. */
export interface CardTokenInput {
  token: string;
  /** Bandeira (payment_method_id: visa, master, elo...). */
  paymentMethodId: string;
  issuerId?: string | null;
  /** Só para exibir ("•••• 4242"). */
  last4?: string | null;
}

const REASON = (pack: CreditPack) =>
  `Capricha - plano ${pack.name} (${pack.credits} créditos por mês)`;

function requirePack(packKey: string): CreditPack {
  const pack = findCreditPack(packKey);
  if (!pack) throw new OrdersError("invalid_input", "Plano inválido.");
  return pack;
}

function requireProvider(): void {
  if (!subscriptionProviderEnabled() && !subscriptionSimulationEnabled())
    throw new OrdersError(
      "invalid_input",
      "Pagamentos indisponíveis no momento. Tente mais tarde.",
    );
}

// ── Leitura ───────────────────────────────────────────────────────────────────────────────────────

/** Assinatura da loja: a não cancelada, senão a mais recente. */
export async function getStoreSubscription(
  storeId: string,
): Promise<SubscriptionRow | null> {
  const rows = await withStore(storeId, (tx) =>
    tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.storeId, storeId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(10),
  );
  return rows.find((r) => r.status !== "cancelled") ?? rows[0] ?? null;
}

/** Assinatura da pessoa ainda sem loja (primeira assinatura, §5.4.1): a não cancelada, senão a mais recente. */
export async function getUserSubscription(
  userId: string,
): Promise<SubscriptionRow | null> {
  const rows = await withUser(userId, (tx) =>
    tx
      .select()
      .from(subscriptions)
      .where(
        and(eq(subscriptions.userId, userId), isNull(subscriptions.storeId)),
      )
      .orderBy(desc(subscriptions.createdAt))
      .limit(10),
  );
  return rows.find((r) => r.status !== "cancelled") ?? rows[0] ?? null;
}

export type SubscriptionPaymentRow = typeof payments.$inferSelect;

/** Histórico de cobranças da loja (mais novas primeiro). */
export async function listSubscriptionPayments(
  storeId: string,
  limit = 12,
): Promise<SubscriptionPaymentRow[]> {
  return withStore(storeId, (tx) =>
    tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.storeId, storeId),
          inArray(payments.source, ["subscription", "upgrade"]),
        ),
      )
      .orderBy(desc(payments.createdAt))
      .limit(limit),
  );
}

// ── Assinar ───────────────────────────────────────────────────────────────────────────────────────

export type SubscribeResult =
  /** Primeira cobrança aprovada (simulação, ou o Mercado Pago já respondeu). */
  | { status: "approved"; subscriptionId: string }
  /** Assinatura aceita; a cobrança chega pelo webhook (a tela acompanha). */
  | { status: "processing"; subscriptionId: string }
  /** Reassinatura dentro do mês já pago: a primeira cobrança fica para o vencimento. */
  | { status: "scheduled"; subscriptionId: string; startDate: Date }
  /** Cartão recusado: nada foi cobrado. */
  | { status: "rejected"; subscriptionId: string };

/**
 * Primeira assinatura, antes de existir a loja (§5.4.1): confere o cupom, cria a assinatura no Mercado
 * Pago com o cartão e espera a primeira cobrança aprovada para liberar a criação da loja.
 */
export async function startFirstSubscription(input: {
  userId: string;
  email: string;
  packKey: string;
  card: CardTokenInput;
  coupon: string | null;
  backUrl: string;
}): Promise<SubscribeResult> {
  requireProvider();
  const pack = requirePack(input.packKey);
  const db = getSystemDb();
  const [owned] = await db
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.ownerUserId, input.userId));
  if (owned)
    throw new OrdersError(
      "store_exists",
      "Você já tem loja: troque de plano em Créditos.",
    );
  // Oferta de volta (§5.4.3): primeiro mês com desconto, ligada ao contato da pessoa.
  const offer = await winbackOfferForUser(input.userId, input.email);
  const introPriceCents = offer
    ? winbackIntroPriceCents(pack.priceCents)
    : null;
  let coupon: { code: string; bonusCredits: number } | null = null;
  if (input.coupon?.trim()) {
    const check = await checkCouponForUser(input.userId, input.coupon);
    if (!check.ok) throw new OrdersError("invalid_coupon", check.message);
    coupon = check;
  }

  const live = await liveUserSubscription(input.userId);
  let sub: SubscriptionRow;
  if (live) {
    // Criação anterior sem resposta do Mercado Pago: tenta de novo com o mesmo id (mesma idempotência).
    if (live.status !== "pending" || live.mpPreapprovalId || live.storeId)
      throw new OrdersError(
        "charge_in_progress",
        "Sua assinatura já está sendo processada. Aguarde a confirmação do pagamento.",
      );
    const [row] = await withUser(input.userId, (tx) =>
      tx
        .update(subscriptions)
        .set({
          packKey: pack.key,
          priceCents: pack.priceCents,
          couponCode: coupon?.code ?? null,
          couponBonusCredits: coupon?.bonusCredits ?? 0,
          introPriceCents,
          cardBrand: input.card.paymentMethodId,
          cardLast4: input.card.last4 ?? null,
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, live.id))
        .returning(),
    );
    sub = row ?? live;
  } else {
    sub = await insertSubscription(input.userId, null, {
      packKey: pack.key,
      priceCents: pack.priceCents,
      status: "pending",
      couponCode: coupon?.code ?? null,
      couponBonusCredits: coupon?.bonusCredits ?? 0,
      introPriceCents,
      cardBrand: input.card.paymentMethodId,
      cardLast4: input.card.last4 ?? null,
    });
  }
  return createAtProvider(sub, pack, {
    email: input.email,
    card: input.card,
    backUrl: input.backUrl,
    startDate: null,
  });
}

/**
 * Assinar de novo (depois de cancelar, ou loja antiga sem plano). Dentro do mês já pago, a primeira
 * cobrança fica para o fim desse mês (nada é cobrado agora).
 */
export async function resubscribe(input: {
  storeId: string;
  userId: string;
  email: string;
  packKey: string;
  card: CardTokenInput;
  backUrl: string;
  now?: Date;
}): Promise<SubscribeResult> {
  requireProvider();
  const pack = requirePack(input.packKey);
  const now = input.now ?? new Date();
  const current = await getStoreSubscription(input.storeId);
  if (current && current.status !== "cancelled")
    throw new OrdersError(
      "charge_in_progress",
      "Seu plano já está ativo. Para mudar, use Trocar de plano.",
    );
  const paidUntil =
    current?.currentPeriodEnd &&
    current.currentPeriodEnd.getTime() > now.getTime()
      ? current.currentPeriodEnd
      : null;
  const sub = await insertSubscription(input.userId, input.storeId, {
    packKey: pack.key,
    priceCents: pack.priceCents,
    status: "pending",
    currentPeriodEnd: paidUntil,
    cardBrand: input.card.paymentMethodId,
    cardLast4: input.card.last4 ?? null,
  });
  return createAtProvider(sub, pack, {
    email: input.email,
    card: input.card,
    backUrl: input.backUrl,
    startDate: paidUntil,
  });
}

async function liveUserSubscription(
  userId: string,
): Promise<SubscriptionRow | null> {
  const [row] = await getSystemDb()
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        inArray(subscriptions.status, [...LIVE_SUBSCRIPTION_STATUSES]),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function insertSubscription(
  userId: string,
  storeId: string | null,
  values: Omit<typeof subscriptions.$inferInsert, "userId" | "storeId" | "id">,
): Promise<SubscriptionRow> {
  try {
    const [row] = await getSystemDb()
      .insert(subscriptions)
      .values({ ...values, userId, storeId })
      .returning();
    if (!row) throw new Error("falha ao criar assinatura");
    return row;
  } catch (err) {
    if (uniqueViolation(err) === "subscriptions_live_user_key")
      throw new OrdersError(
        "charge_in_progress",
        "Você já tem uma assinatura em andamento.",
      );
    throw err;
  }
}

async function createAtProvider(
  sub: SubscriptionRow,
  pack: CreditPack,
  opts: {
    email: string;
    card: CardTokenInput;
    backUrl: string;
    startDate: Date | null;
  },
): Promise<SubscribeResult> {
  const db = getSystemDb();
  if (subscriptionSimulationEnabled()) {
    if (opts.card.token === SIMULATED_REFUSED_TOKEN) {
      await markCancelled(sub.id, "first_charge_failed");
      return { status: "rejected", subscriptionId: sub.id };
    }
    const mpId = `sim-${sub.id}`;
    await db
      .update(subscriptions)
      .set({
        mpPreapprovalId: mpId,
        status: "authorized",
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, sub.id));
    if (opts.startDate)
      return {
        status: "scheduled",
        subscriptionId: sub.id,
        startDate: opts.startDate,
      };
    const now = new Date();
    const res = await handleInvoice(
      {
        id: `sim-inv-${randomUUID()}`,
        preapprovalId: mpId,
        status: "processed",
        paymentId: `sim-pay-${randomUUID()}`,
        paymentStatus: "approved",
        amountCents: firstChargeCents(sub, pack, opts.startDate),
        date: now,
        raw: { simulated: true },
      },
      null,
    );
    return res?.payment.status === "approved"
      ? { status: "approved", subscriptionId: sub.id }
      : { status: "processing", subscriptionId: sub.id };
  }

  let pre: ProviderPreapproval;
  try {
    pre = await createPreapproval({
      subscriptionId: sub.id,
      payerEmail: opts.email,
      cardTokenId: opts.card.token,
      amountCents: firstChargeCents(sub, pack, opts.startDate),
      reason: REASON(pack),
      backUrl: opts.backUrl,
      startDate: opts.startDate,
    });
  } catch (err) {
    if (isProviderRefusal(err)) {
      logProviderRefusal(sub.id, err);
      await markCancelled(sub.id, "first_charge_failed");
      if (isProviderAuthError(err)) throw err; // nada cobrado; a tela explica que não é o cartão
      return { status: "rejected", subscriptionId: sub.id };
    }
    // Sem resposta: fica pendente; a conciliação procura pelo nosso id no Mercado Pago.
    throw err;
  }
  await db
    .update(subscriptions)
    .set({
      mpPreapprovalId: pre.id,
      status: mapPreapprovalStatus(pre.status) ?? "authorized",
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.id, sub.id));
  if (mapPreapprovalStatus(pre.status) === "cancelled") {
    await markCancelled(sub.id, "first_charge_failed");
    return { status: "rejected", subscriptionId: sub.id };
  }
  if (opts.startDate)
    return {
      status: "scheduled",
      subscriptionId: sub.id,
      startDate: opts.startDate,
    };
  return { status: "processing", subscriptionId: sub.id };
}

async function markCancelled(
  subscriptionId: string,
  reason: "user" | "provider" | "first_charge_failed",
): Promise<void> {
  const now = new Date();
  await getSystemDb()
    .update(subscriptions)
    .set({
      status: "cancelled",
      cancelReason: reason,
      cancelledAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(subscriptions.id, subscriptionId),
        sql`${subscriptions.status} <> 'cancelled'`,
      ),
    );
}

// ── Cobranças (webhook e conciliação) ─────────────────────────────────────────────────────────────

/**
 * Uma fatura mensal da assinatura: cria o pagamento correspondente na primeira vez (um por fatura) e
 * aplica o status. Aprovada → créditos do plano cobrado (o cupom entra na primeira). Idempotente.
 */
export async function handleInvoice(
  invoice: ProviderInvoice,
  nextPaymentDate: Date | null,
  now: Date = new Date(),
): Promise<PaymentUpdateResult | null> {
  if (!invoice.preapprovalId) return null;
  const preapprovalId = invoice.preapprovalId;
  const out = await getSystemDb().transaction(async (tx) => {
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.mpPreapprovalId, preapprovalId))
      .for("update");
    if (!sub)
      throw new OrdersError(
        "not_found",
        `Assinatura ${preapprovalId} não encontrada.`,
      );
    let [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.providerInvoiceId, invoice.id))
      .for("update");
    if (!payment) {
      const amountCents = invoice.amountCents ?? sub.priceCents;
      const pack = packForAmount(amountCents) ?? findCreditPack(sub.packKey);
      if (!pack) throw new Error(`plano ${sub.packKey} inexistente`);
      // Cupom de criadora: só na primeira cobrança da assinatura.
      const [withCoupon] = sub.couponCode
        ? await tx
            .select({ id: payments.id })
            .from(payments)
            .where(
              and(
                eq(payments.subscriptionId, sub.id),
                isNotNull(payments.couponCode),
              ),
            )
            .limit(1)
        : [];
      const coupon = sub.couponCode && !withCoupon;
      [payment] = await tx
        .insert(payments)
        .values({
          storeId: sub.storeId,
          userId: sub.userId,
          packKey: pack.key,
          credits: pack.credits,
          amountCents,
          source: "subscription",
          subscriptionId: sub.id,
          providerInvoiceId: invoice.id,
          couponCode: coupon ? sub.couponCode : null,
          couponBonusCredits: coupon ? sub.couponBonusCredits : 0,
        })
        .returning();
      if (!payment) throw new Error("falha ao registrar a cobrança");
    }
    return applyPaymentUpdateTx(tx, {
      paymentId: payment.id,
      status: mapInvoiceStatus({
        invoiceStatus: invoice.status,
        paymentStatus: invoice.paymentStatus,
      }),
      providerPaymentId: invoice.paymentId,
      paidAmountCents: invoice.amountCents,
      raw: invoice.raw,
      now,
      nextPaymentDate,
    });
  });
  await dispatchJobs(out.jobs);
  await runSubscriptionEffects(out.effects);
  if (out.result?.payment.status === "approved")
    await endIntroPrice(preapprovalId);
  return out.result;
}

/**
 * Oferta de volta (§5.4.3): o primeiro mês saiu com desconto; aprovada a cobrança, o valor no Mercado Pago
 * sobe para o preço normal do plano (`price_cents`). Falhou? `amount_sync_pending` e o worker repete.
 */
async function endIntroPrice(preapprovalId: string): Promise<void> {
  const [row] = await getSystemDb()
    .update(subscriptions)
    .set({
      introPriceCents: null,
      amountSyncPending: true,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(subscriptions.mpPreapprovalId, preapprovalId),
        isNotNull(subscriptions.introPriceCents),
      ),
    )
    .returning({ id: subscriptions.id });
  if (row) await syncSubscriptionAmount(row.id);
}

/** Mudança na assinatura do Mercado Pago (aceita, cancelada/pausada lá). */
export async function handlePreapproval(
  pre: ProviderPreapproval,
): Promise<SubscriptionRow | null> {
  const db = getSystemDb();
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.mpPreapprovalId, pre.id));
  if (!sub) return null;
  const mapped = mapPreapprovalStatus(pre.status);
  if (mapped === "cancelled" && sub.status !== "cancelled")
    await markCancelled(sub.id, "provider");
  else if (mapped === "authorized" && sub.status === "pending")
    await db
      .update(subscriptions)
      .set({ status: "authorized", updatedAt: new Date() })
      .where(eq(subscriptions.id, sub.id));
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, sub.id));
  return row ?? null;
}

/** Pagamento avulso no cartão (diferença do upgrade). */
export async function handleCardPayment(
  p: ProviderCardPayment,
): Promise<PaymentUpdateResult | null> {
  if (!p.externalReference || !isUuid(p.externalReference)) return null;
  const [row] = await getSystemDb()
    .select({ id: payments.id })
    .from(payments)
    .where(eq(payments.id, p.externalReference));
  if (!row) return null;
  return applyPaymentUpdate({
    paymentId: row.id,
    status: mapPaymentStatus(p.status),
    providerPaymentId: p.id,
    paidAmountCents: p.amountCents,
    raw: p.raw,
  });
}

/**
 * Aviso do webhook do Mercado Pago (já com a assinatura do aviso validada): registra, consulta o
 * recurso na API (nunca confia no corpo) e aplica. Lança em erro inesperado (o Mercado Pago repete).
 */
export async function processMercadoPagoNotification(input: {
  topic: string;
  resourceId: string;
}): Promise<{ handled: boolean }> {
  const db = getSystemDb();
  const [event] = await db
    .insert(webhookEvents)
    .values({ topic: input.topic, resourceId: input.resourceId })
    .returning({ id: webhookEvents.id });
  const finish = (error: string | null) =>
    event
      ? db
          .update(webhookEvents)
          .set({ processedAt: new Date(), error })
          .where(eq(webhookEvents.id, event.id))
      : Promise.resolve();
  try {
    let handled = false;
    switch (input.topic) {
      case "subscription_preapproval":
        handled = Boolean(
          await handlePreapproval(await getPreapproval(input.resourceId)),
        );
        break;
      case "subscription_authorized_payment": {
        const invoice = await getInvoice(input.resourceId);
        const pre = invoice.preapprovalId
          ? await getPreapproval(invoice.preapprovalId).catch(() => null)
          : null;
        handled = Boolean(
          await handleInvoice(invoice, pre?.nextPaymentDate ?? null),
        );
        break;
      }
      case "payment":
        handled = Boolean(
          await handleCardPayment(await getCardPayment(input.resourceId)),
        );
        break;
    }
    await finish(null);
    return { handled };
  } catch (err) {
    await finish(
      err instanceof Error ? err.message.slice(0, 500) : String(err),
    );
    throw err;
  }
}

// ── Plano: trocar, cancelar, cartão ───────────────────────────────────────────────────────────────

async function requireLiveStoreSubscription(
  storeId: string,
): Promise<SubscriptionRow> {
  const sub = await getStoreSubscription(storeId);
  if (!sub || sub.status === "cancelled")
    throw new OrdersError("not_found", "Você não tem um plano ativo.");
  return sub;
}

export type PlanChangeResult =
  /** Plano menor: vale a partir da próxima cobrança. */
  | { status: "scheduled"; pack: CreditPack }
  /** Desistiu do plano menor agendado: continua no atual. */
  | { status: "kept"; pack: CreditPack }
  /** Upgrade pago: plano novo e créditos já valem. */
  | { status: "approved"; pack: CreditPack; quote: UpgradeQuote }
  /** Upgrade em processamento no Mercado Pago. */
  | { status: "pending"; pack: CreditPack; quote: UpgradeQuote }
  /** Cartão recusado: nada mudou. */
  | { status: "rejected"; pack: CreditPack; quote: UpgradeQuote };

/** Quanto custa subir agora (para a tela mostrar antes de pedir o cartão). */
export async function quotePlanUpgrade(
  storeId: string,
  packKey: string,
  now: Date = new Date(),
): Promise<UpgradeQuote | null> {
  const sub = await getStoreSubscription(storeId);
  const next = findCreditPack(packKey);
  const current = sub ? findCreditPack(sub.packKey) : null;
  if (!sub || !next || !current || sub.status === "cancelled") return null;
  if (planChangeKind(current, next) !== "upgrade") return null;
  return quoteUpgrade({ current, next, periodEnd: sub.currentPeriodEnd, now });
}

/**
 * Trocar de plano (§5.5). Mais caro: cobra agora a diferença proporcional no cartão (token novo do
 * Brick), a diferença de créditos entra já e o valor mensal sobe a partir da próxima cobrança. Mais
 * barato: só troca o valor da próxima cobrança. Escolher o plano atual desfaz um plano menor agendado.
 */
export async function changePlan(input: {
  storeId: string;
  email: string;
  packKey: string;
  card?: CardTokenInput | null;
  notificationUrl?: string | null;
  now?: Date;
}): Promise<PlanChangeResult> {
  requireProvider();
  const now = input.now ?? new Date();
  const next = requirePack(input.packKey);
  const sub = await requireLiveStoreSubscription(input.storeId);
  if (sub.status === "past_due")
    throw new OrdersError(
      "card_required",
      "A última cobrança foi recusada. Troque o cartão antes de mudar de plano.",
    );
  if (!sub.currentPeriodEnd)
    throw new OrdersError(
      "charge_in_progress",
      "Sua assinatura ainda está sendo confirmada. Tente de novo em instantes.",
    );
  const current = requirePack(sub.packKey);
  const kind = planChangeKind(current, next);

  if (kind === "same") {
    if (!sub.nextPackKey)
      throw new OrdersError("invalid_input", "Este já é o seu plano.");
    await setMonthlyAmount(sub, current, null);
    return { status: "kept", pack: current };
  }
  if (kind === "downgrade") {
    await setMonthlyAmount(sub, next, next.key);
    return { status: "scheduled", pack: next };
  }

  // Upgrade: diferença proporcional agora, no cartão.
  if (!input.card?.token)
    throw new OrdersError(
      "card_required",
      "Confirme o cartão para pagar a diferença.",
    );
  const quote = quoteUpgrade({
    current,
    next,
    periodEnd: sub.currentPeriodEnd,
    now,
  });
  const [inFlight] = await withStore(input.storeId, (tx) =>
    tx
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.subscriptionId, sub.id),
          eq(payments.source, "upgrade"),
          eq(payments.status, "pending"),
        ),
      )
      .limit(1),
  );
  if (inFlight)
    throw new OrdersError(
      "charge_in_progress",
      "Já há uma troca de plano sendo processada. Aguarde a confirmação.",
    );
  const [payment] = await withStore(input.storeId, (tx) =>
    tx
      .insert(payments)
      .values({
        storeId: input.storeId,
        userId: sub.userId,
        packKey: next.key,
        credits: quote.credits,
        amountCents: quote.amountCents,
        source: "upgrade",
        subscriptionId: sub.id,
        upgradeToPackKey: next.key,
      })
      .returning(),
  );
  if (!payment) throw new Error("falha ao registrar a troca de plano");

  let status: ReturnType<typeof mapPaymentStatus>;
  let providerPaymentId: string;
  let raw: unknown;
  if (subscriptionSimulationEnabled()) {
    status =
      input.card.token === SIMULATED_REFUSED_TOKEN ? "rejected" : "approved";
    providerPaymentId = `sim-pay-${randomUUID()}`;
    raw = { simulated: true };
  } else {
    try {
      const p = await createCardPayment({
        paymentId: payment.id,
        amountCents: quote.amountCents,
        cardTokenId: input.card.token,
        paymentMethodId: input.card.paymentMethodId,
        issuerId: input.card.issuerId,
        payerEmail: input.email,
        description: `Capricha - troca para o plano ${next.name}`,
        notificationUrl: input.notificationUrl,
      });
      status = mapPaymentStatus(p.status);
      providerPaymentId = p.id;
      raw = p.raw;
    } catch (err) {
      if (!isProviderRefusal(err)) throw err; // sem resposta: a conciliação procura pelo nosso id
      await applyPaymentUpdate({
        paymentId: payment.id,
        status: "rejected",
        providerPaymentId: null,
        paidAmountCents: null,
        raw: { error: (err as { body?: unknown }).body ?? null },
      });
      if (isProviderAuthError(err)) throw err; // nada cobrado; a tela explica que não é o cartão
      return { status: "rejected", pack: next, quote };
    }
  }
  const res = await applyPaymentUpdate({
    paymentId: payment.id,
    status,
    providerPaymentId,
    paidAmountCents: status === "approved" ? quote.amountCents : null,
    raw,
    now,
  });
  const final = res.payment.status;
  return {
    status:
      final === "approved"
        ? "approved"
        : final === "pending"
          ? "pending"
          : "rejected",
    pack: next,
    quote,
  };
}

/** Novo valor mensal no Mercado Pago (e o plano agendado para a próxima cobrança). */
async function setMonthlyAmount(
  sub: SubscriptionRow,
  pack: CreditPack,
  nextPackKey: string | null,
): Promise<void> {
  if (subscriptionProviderEnabled() && sub.mpPreapprovalId)
    await updatePreapproval(sub.mpPreapprovalId, {
      amountCents: pack.priceCents,
    });
  await getSystemDb()
    .update(subscriptions)
    .set({
      priceCents: pack.priceCents,
      nextPackKey,
      amountSyncPending: false,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.id, sub.id));
}

/** Trocar o cartão: o Mercado Pago passa a cobrar no novo (inclusive as novas tentativas em atraso). */
export async function updateSubscriptionCard(input: {
  storeId: string;
  card: CardTokenInput;
}): Promise<void> {
  requireProvider();
  const sub = await requireLiveStoreSubscription(input.storeId);
  if (subscriptionProviderEnabled()) {
    if (!sub.mpPreapprovalId)
      throw new OrdersError(
        "charge_in_progress",
        "Sua assinatura ainda está sendo confirmada. Tente de novo em instantes.",
      );
    await updatePreapproval(sub.mpPreapprovalId, {
      cardTokenId: input.card.token,
    });
  }
  await getSystemDb()
    .update(subscriptions)
    .set({
      cardBrand: input.card.paymentMethodId,
      cardLast4: input.card.last4 ?? null,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.id, sub.id));
}

/**
 * Cancelar: o Mercado Pago para de cobrar. Os créditos continuam; o mês já pago segue valendo
 * (pode assinar de novo sem pagar antes do fim dele).
 */
export async function cancelSubscription(
  storeId: string,
): Promise<SubscriptionRow> {
  const sub = await requireLiveStoreSubscription(storeId);
  await cancelAtProvider(sub);
  await markCancelled(sub.id, "user");
  const [row] = await getSystemDb()
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, sub.id));
  return row ?? sub;
}

async function cancelAtProvider(sub: SubscriptionRow): Promise<void> {
  if (!subscriptionProviderEnabled() || !sub.mpPreapprovalId) return;
  try {
    await updatePreapproval(sub.mpPreapprovalId, { status: "cancelled" });
  } catch (err) {
    // Já cancelada lá: segue. Outro erro: não marca como cancelada (a vendedora tenta de novo).
    const pre = await getPreapproval(sub.mpPreapprovalId).catch(() => null);
    if (mapPreapprovalStatus(pre?.status) !== "cancelled") throw err;
  }
}

/** Loja encerrada/apagada: nenhuma cobrança nova (melhor esforço; erro fica no log). */
export async function cancelStoreSubscriptionQuietly(
  storeId: string,
): Promise<void> {
  try {
    const sub = await getStoreSubscription(storeId);
    if (!sub || sub.status === "cancelled") return;
    await cancelAtProvider(sub);
    await markCancelled(sub.id, "user");
  } catch (err) {
    console.error(
      `[assinatura] falha ao cancelar a assinatura da loja ${storeId}`,
      err,
    );
  }
}

// ── Criação da loja ───────────────────────────────────────────────────────────────────────────────

/** A assinatura sem loja da pessoa passa para a loja nova (mesma transação da criação). */
export async function claimUserSubscription(
  tx: Parameters<Parameters<typeof withUser>[1]>[0],
  userId: string,
  storeId: string,
): Promise<void> {
  await tx
    .update(subscriptions)
    .set({ storeId, updatedAt: new Date() })
    .where(
      and(eq(subscriptions.userId, userId), isNull(subscriptions.storeId)),
    );
}

// ── Conciliação (worker) ──────────────────────────────────────────────────────────────────────────

const RECONCILE_AFTER_MS = 30 * 60 * 1000;

/**
 * Confere com o Mercado Pago o que pode ter ficado para trás (webhook perdido, criação sem resposta,
 * valor mensal não atualizado). Idempotente.
 */
export async function reconcileSubscriptions(
  now: Date = new Date(),
): Promise<{ checked: number; charges: number; amountSynced: number }> {
  const out = { checked: 0, charges: 0, amountSynced: 0 };
  if (!subscriptionProviderEnabled()) return out;
  const db = getSystemDb();
  const stale = new Date(now.getTime() - RECONCILE_AFTER_MS);

  // Criação sem resposta: procura pelo nosso id; não achou em 30 min → cancelada.
  const orphans = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "pending"),
        isNull(subscriptions.mpPreapprovalId),
        lt(subscriptions.createdAt, stale),
      ),
    )
    .limit(50);
  for (const sub of orphans) {
    try {
      const pre = await findPreapprovalByReference(sub.id);
      if (!pre) {
        await markCancelled(sub.id, "provider");
        continue;
      }
      await db
        .update(subscriptions)
        .set({ mpPreapprovalId: pre.id, updatedAt: now })
        .where(eq(subscriptions.id, sub.id));
      await handlePreapproval(pre);
    } catch (err) {
      console.error(`[assinatura] conciliação ${sub.id}`, err);
    }
  }

  // Assinaturas que pedem conferência: aguardando cobrança, em atraso, valor a atualizar, mês vencido.
  const due = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        isNotNull(subscriptions.mpPreapprovalId),
        inArray(subscriptions.status, [...LIVE_SUBSCRIPTION_STATUSES]),
        or(isNull(subscriptions.syncedAt), lt(subscriptions.syncedAt, stale)),
        or(
          inArray(subscriptions.status, ["pending", "authorized", "past_due"]),
          eq(subscriptions.amountSyncPending, true),
          lt(subscriptions.currentPeriodEnd, now),
        ),
      ),
    )
    .limit(100);
  for (const sub of due) {
    out.checked++;
    try {
      out.charges += await reconcileOne(sub);
      if (sub.amountSyncPending && (await syncSubscriptionAmount(sub.id)))
        out.amountSynced++;
    } catch (err) {
      console.error(`[assinatura] conciliação ${sub.id}`, err);
    } finally {
      await db
        .update(subscriptions)
        .set({ syncedAt: now })
        .where(eq(subscriptions.id, sub.id));
    }
  }

  // Diferença de upgrade sem resposta: procura pelo nosso id; sem nada em 2 h → cancelada.
  const upgrades = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.source, "upgrade"),
        eq(payments.status, "pending"),
        lt(payments.createdAt, stale),
      ),
    )
    .limit(50);
  for (const p of upgrades) {
    try {
      const found = await findCardPaymentByReference(p.id);
      if (found) await handleCardPayment(found);
      else if (p.createdAt.getTime() < now.getTime() - 2 * 60 * 60 * 1000)
        await applyPaymentUpdate({
          paymentId: p.id,
          status: "cancelled",
          providerPaymentId: null,
          paidAmountCents: null,
        });
    } catch (err) {
      console.error(`[assinatura] conciliação do upgrade ${p.id}`, err);
    }
  }
  return out;
}

/** Confere uma assinatura agora (a tela de espera chama, no máximo a cada 15 s). */
export async function refreshSubscription(
  subscriptionId: string,
  now: Date = new Date(),
): Promise<void> {
  if (!subscriptionProviderEnabled()) return;
  const db = getSystemDb();
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId));
  if (!sub?.mpPreapprovalId) return;
  if (sub.syncedAt && now.getTime() - sub.syncedAt.getTime() < 15_000) return;
  await db
    .update(subscriptions)
    .set({ syncedAt: now })
    .where(eq(subscriptions.id, sub.id));
  await reconcileOne(sub);
}

async function reconcileOne(sub: SubscriptionRow): Promise<number> {
  if (!sub.mpPreapprovalId) return 0;
  const pre = await getPreapproval(sub.mpPreapprovalId);
  await handlePreapproval(pre);
  let n = 0;
  for (const invoice of await searchInvoices(sub.mpPreapprovalId)) {
    const res = await handleInvoice(invoice, pre.nextPaymentDate);
    if (res?.credited || res?.awaitingStore) n++;
  }
  return n;
}

// ── util ──────────────────────────────────────────────────────────────────────────────────────────

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(v: string): boolean {
  return UUID_RE.test(v);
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

/** Motivo da recusa do Mercado Pago no log (só status, mensagem e códigos: nada do cartão). */
function logProviderRefusal(subscriptionId: string, err: unknown): void {
  if (!(err instanceof ProviderError)) return;
  const body = (err.body ?? {}) as {
    message?: unknown;
    error?: unknown;
    cause?: unknown;
  };
  const cause = Array.isArray(body.cause)
    ? body.cause.map((c: { code?: unknown; description?: unknown }) => ({
        code: c?.code,
        description: c?.description,
      }))
    : undefined;
  console.warn("[assinatura] Mercado Pago recusou", {
    subscriptionId,
    status: err.status,
    message: body.message,
    error: body.error,
    cause,
  });
}

/** Valor da primeira cobrança: com a oferta de volta (§5.4.3), o do primeiro mês com desconto. */
function firstChargeCents(
  sub: SubscriptionRow,
  pack: CreditPack,
  startDate: Date | null,
): number {
  return !startDate && sub.introPriceCents !== null
    ? sub.introPriceCents
    : pack.priceCents;
}
