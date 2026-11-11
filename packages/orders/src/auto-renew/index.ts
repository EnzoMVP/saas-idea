// Plano mensal (§5.5): assinatura no cartão, troca de plano, cancelar/reativar, varredura do worker
// (avisar → vencimento → cobrar) e conclusão do ciclo quando o pagamento é resolvido.
//
// Garantias contra cobrança dupla:
// - um ciclo aberto por loja (índice único parcial em auto_renew_cycles);
// - a decisão de cobrar e a criação do pagamento acontecem numa transação com a loja e o ciclo travados;
// - um pagamento por ciclo (índice único) e o id do pagamento é a chave de idempotência no provedor;
// - cobrança na hora (troca/reativação) recusa se já há cobrança do plano em andamento;
// - os créditos só entram pelo `applyPaymentUpdate` (pagamento travado + índice único no extrato).

import { getSystemDb, schema, type Tx, withStore } from "@capaki/db";
import {
  AUTO_RENEW_RECONCILE_MINUTES,
  type AutoRenewSkipReason,
  availableCredits,
  type CreditPack,
  decideAutoRenewTick,
  findCreditPack,
  isAutoRenewReady,
  OPEN_AUTO_RENEW_CYCLE_STATUSES,
  planChangeKind,
  reactivationNeedsCharge,
} from "@capaki/domain";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { OrdersError } from "../errors";
import { dispatchJobs, job, type QueuedJob } from "../jobs";
import { lockStore } from "../ledger";
import {
  applyPaymentUpdate,
  checkCouponForUser,
  createUserSubscriptionPayment,
  type PaymentRow,
  type PaymentUpdateResult,
} from "../payments";
import {
  type CardTokenInput,
  chargeSavedCard,
  fetchRecurringOrder,
  ProviderError,
  registerCard,
  removeCard,
} from "./provider";
import { paymentCard } from "./settle";

export * from "./provider";
export * from "./settle";

const { autoRenewSettings, autoRenewCycles, payments, stores } = schema;

export type AutoRenewSettingsRow = typeof autoRenewSettings.$inferSelect;
export type AutoRenewCycleRow = typeof autoRenewCycles.$inferSelect;

export interface AutoRenewStatus {
  settings: AutoRenewSettingsRow | null;
  pack: CreditPack | null;
  /** Ativo, com cartão e vencimento: cobra sozinho no vencimento. */
  ready: boolean;
  /** Ciclo aberto (aviso dado ou cobrança em andamento). */
  openCycle: AutoRenewCycleRow | null;
  /** Último ciclo encerrado (para mostrar "renovado em…" ou "cobrança recusada"). */
  lastClosedCycle: AutoRenewCycleRow | null;
  /** Cobrança do plano feita na hora ainda aguardando o Mercado Pago (troca/reativação). */
  pendingCharge: PaymentRow | null;
}

function settingsState(
  s: AutoRenewSettingsRow | null,
  storeActive = true,
): {
  enabled: boolean;
  hasCard: boolean;
  pack: CreditPack | null;
  periodEnd: Date | null;
} {
  return {
    enabled: Boolean(s?.enabled) && storeActive,
    hasCard: Boolean(s?.providerPaymentProfileId && s.providerCustomerId),
    pack: s ? (findCreditPack(s.packKey) ?? null) : null,
    periodEnd: s?.currentPeriodEnd ?? null,
  };
}

export async function getAutoRenewStatus(
  storeId: string,
): Promise<AutoRenewStatus> {
  return withStore(storeId, async (tx) => {
    const [settings] = await tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId));
    const recent = await tx
      .select()
      .from(autoRenewCycles)
      .where(eq(autoRenewCycles.storeId, storeId))
      .orderBy(desc(autoRenewCycles.createdAt))
      .limit(5);
    const [pendingCharge] = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.storeId, storeId),
          eq(payments.source, "subscription"),
          eq(payments.status, "pending"),
        ),
      )
      .orderBy(desc(payments.createdAt))
      .limit(1);
    const open = recent.find((c) =>
      (OPEN_AUTO_RENEW_CYCLE_STATUSES as readonly string[]).includes(c.status),
    );
    const closed = recent.find((c) => c !== open);
    const state = settingsState(settings ?? null);
    return {
      settings: settings ?? null,
      pack: state.pack,
      ready: isAutoRenewReady(state),
      openCycle: open ?? null,
      lastClosedCycle: closed ?? null,
      pendingCharge: pendingCharge ?? null,
    };
  });
}

/** Encerra o ciclo aberto sem cobrar (só se ainda estiver só avisado). */
async function skipNotifiedCycle(
  tx: Tx,
  storeId: string,
  reason: AutoRenewSkipReason,
  now: Date,
): Promise<void> {
  await tx
    .update(autoRenewCycles)
    .set({ status: "skipped", outcomeReason: reason, finishedAt: now })
    .where(
      and(
        eq(autoRenewCycles.storeId, storeId),
        eq(autoRenewCycles.status, "notified"),
      ),
    );
}

/**
 * Cancelar o plano: nada mais é cobrado (o aviso pendente é cancelado na hora). Os créditos que sobraram
 * continuam no saldo e a loja segue no ar. Uma cobrança já enviada ao provedor não é desfeita.
 */
export async function cancelPlan(
  storeId: string,
  now = new Date(),
): Promise<void> {
  await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    await tx
      .update(autoRenewSettings)
      .set({ enabled: false, disabledReason: null, updatedAt: now })
      .where(eq(autoRenewSettings.storeId, storeId));
    await skipNotifiedCycle(tx, storeId, "disabled", now);
  });
}

export type PlanChargeResult =
  /** Plano religado sem cobrança (o mês pago ainda não venceu). */
  | { status: "resumed" }
  /** Plano de menor valor: passa a valer no próximo vencimento. */
  | { status: "scheduled"; pack: CreditPack }
  /** Cobrança feita na hora e já aprovada (créditos no saldo). */
  | { status: "approved"; pack: CreditPack }
  /** Cobrança enviada; o Mercado Pago confirma em instantes (webhook). */
  | { status: "pending"; pack: CreditPack }
  /** Cartão recusado: nada mudou no plano. */
  | { status: "rejected"; pack: CreditPack };

/**
 * Cobra um plano na hora no cartão salvo da loja (a vendedora está na tela): troca para um plano maior,
 * reativação depois do vencimento ou primeira assinatura de uma loja antiga. Aprovado → os créditos entram,
 * o plano fica ativo com este pacote e o mês recomeça (`applySubscriptionPayment`).
 */
export async function chargePlanNow(
  storeId: string,
  packKey: string,
): Promise<PlanChargeResult> {
  const pack = findCreditPack(packKey);
  if (!pack) throw new OrdersError("invalid_input", "Plano inválido.");
  const { payment, card } = await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    const [settings] = await tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId))
      .for("update");
    if (!settings?.providerCustomerId || !settings.providerPaymentProfileId)
      throw new OrdersError(
        "card_required",
        "Cadastre o cartão do plano primeiro.",
      );
    const [charging] = await tx
      .select({ id: autoRenewCycles.id })
      .from(autoRenewCycles)
      .where(
        and(
          eq(autoRenewCycles.storeId, storeId),
          eq(autoRenewCycles.status, "charging"),
        ),
      );
    const [pending] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.storeId, storeId),
          eq(payments.source, "subscription"),
          eq(payments.status, "pending"),
        ),
      );
    if (charging || pending)
      throw new OrdersError(
        "charge_in_progress",
        "Já tem uma cobrança do plano em andamento. Aguarde a confirmação.",
      );
    const [row] = await tx
      .insert(payments)
      .values({
        storeId,
        packKey: pack.key,
        credits: pack.credits,
        amountCents: pack.priceCents,
        source: "subscription",
      })
      .returning();
    if (!row) throw new Error("falha ao criar o pagamento do plano");
    return {
      payment: row,
      card: {
        providerCustomerId: settings.providerCustomerId,
        providerPaymentProfileId: settings.providerPaymentProfileId,
      },
    };
  });
  const res = await submitPlanCharge(payment, card);
  const status = res?.payment.status ?? "pending";
  if (status === "approved") return { status: "approved", pack };
  if (status === "pending") return { status: "pending", pack };
  return { status: "rejected", pack };
}

/** Envia a cobrança na hora (vendedora presente) e aplica a resposta, se já veio. */
async function submitPlanCharge(
  payment: PaymentRow,
  card: { providerCustomerId: string; providerPaymentProfileId: string },
): Promise<PaymentUpdateResult | null> {
  let res: Awaited<ReturnType<typeof chargeSavedCard>>;
  try {
    res = await chargeSavedCard({
      payment,
      card,
      firstPayment: false,
      initiator: "customer",
    });
  } catch (err) {
    // Recusa do provedor (HTTP 4xx): o pagamento fica recusado, nada foi cobrado. Erro de rede/5xx deixa
    // pendente: a conciliação reenvia com a mesma chave de idempotência (nunca cobra duas vezes).
    if (err instanceof ProviderError && err.status >= 400 && err.status < 500)
      await applyPaymentUpdate({
        paymentId: payment.id,
        status: "rejected",
        providerPaymentId: null,
        paidAmountCents: null,
        raw: { error: err.message, body: err.body },
      });
    throw err;
  }
  await getSystemDb()
    .update(payments)
    .set({ providerPreferenceId: res.providerOrderId })
    .where(eq(payments.id, payment.id));
  return res.update ? applyPaymentUpdate(res.update) : null;
}

/**
 * Reativar o plano (cancelado ou parado por recusa): dentro do mês pago só religa; vencido, cobra o plano
 * na hora e o mês recomeça.
 */
export async function resumePlan(
  storeId: string,
  now = new Date(),
): Promise<PlanChargeResult> {
  const [settings] = await withStore(storeId, (tx) =>
    tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId)),
  );
  if (!settings)
    throw new OrdersError("invalid_input", "Escolha um plano primeiro.");
  if (!settings.providerPaymentProfileId)
    throw new OrdersError(
      "card_required",
      "Cadastre o cartão do plano primeiro.",
    );
  if (reactivationNeedsCharge(settings.currentPeriodEnd, now))
    return chargePlanNow(storeId, settings.packKey);
  await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    await tx
      .update(autoRenewSettings)
      .set({ enabled: true, disabledReason: null, updatedAt: now })
      .where(eq(autoRenewSettings.storeId, storeId));
  });
  return { status: "resumed" };
}

/**
 * Trocar de plano (§5.5). Mais caro → cobra o plano novo na hora (o mês recomeça). Mais barato → passa a
 * valer no próximo vencimento (um aviso de mensalidade já dado mostra o plano novo).
 */
export async function changePlan(
  storeId: string,
  packKey: string,
  now = new Date(),
): Promise<PlanChargeResult> {
  const pack = findCreditPack(packKey);
  if (!pack) throw new OrdersError("invalid_input", "Plano inválido.");
  const [settings] = await withStore(storeId, (tx) =>
    tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId)),
  );
  const current = settings ? (findCreditPack(settings.packKey) ?? null) : null;
  const kind = planChangeKind(current, pack);
  if (kind === "same") return { status: "scheduled", pack };
  // Plano parado (cancelado/recusado/vencido) também começa na hora, qualquer que seja o valor.
  const running =
    settings?.enabled === true &&
    !reactivationNeedsCharge(settings.currentPeriodEnd, now);
  if (kind === "upgrade" || !running) return chargePlanNow(storeId, pack.key);
  await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    await tx
      .update(autoRenewSettings)
      .set({ packKey: pack.key, updatedAt: now })
      .where(eq(autoRenewSettings.storeId, storeId));
    // Aviso já dado mostra o plano novo (o valor cobrado é sempre o do plano no momento da cobrança).
    await tx
      .update(autoRenewCycles)
      .set({
        packKey: pack.key,
        credits: pack.credits,
        amountCents: pack.priceCents,
      })
      .where(
        and(
          eq(autoRenewCycles.storeId, storeId),
          eq(autoRenewCycles.status, "notified"),
        ),
      );
  });
  return { status: "scheduled", pack };
}

/**
 * Cadastra (ou troca) o cartão do plano. O token vem do MercadoPago.js no navegador. Não muda a situação
 * do plano (plano parado continua parado até ela reativar).
 */
export async function saveAutoRenewCard(input: {
  storeId: string;
  email: string;
  card: CardTokenInput;
  statementDescriptor: string;
  fallbackPackKey: string;
}): Promise<void> {
  const [current] = await withStore(input.storeId, (tx) =>
    tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, input.storeId)),
  );
  const saved = await registerCard({
    ownerKey: input.storeId,
    email: input.email,
    existingCustomerId: current?.providerCustomerId ?? null,
    card: input.card,
    statementDescriptor: input.statementDescriptor,
  });
  const packKey = current?.packKey ?? input.fallbackPackKey;
  if (!findCreditPack(packKey))
    throw new OrdersError("invalid_input", "Plano inválido.");
  await withStore(input.storeId, (tx) =>
    tx
      .insert(autoRenewSettings)
      .values({ storeId: input.storeId, enabled: false, packKey, ...saved })
      .onConflictDoUpdate({
        target: autoRenewSettings.storeId,
        set: { ...saved, updatedAt: new Date() },
      }),
  );
  // O cartão antigo deixa de ser usado; remover no provedor é só limpeza.
  if (
    current?.providerCustomerId &&
    current.providerPaymentProfileId &&
    current.providerPaymentProfileId !== saved.providerPaymentProfileId
  )
    await removeCard({
      providerCustomerId: current.providerCustomerId,
      providerPaymentProfileId: current.providerPaymentProfileId,
    }).catch((err) =>
      console.warn("[plano] falha ao remover cartão antigo", err),
    );
}

/** Remove o cartão: sem cartão não há plano, então o plano é cancelado e o aviso pendente também. */
export async function removeAutoRenewCard(
  storeId: string,
  now = new Date(),
): Promise<void> {
  const removed = await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    const [current] = await tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId))
      .for("update");
    if (!current) return null;
    await tx
      .update(autoRenewSettings)
      .set({
        enabled: false,
        disabledReason: null,
        providerPaymentProfileId: null,
        cardBrand: null,
        cardLast4: null,
        updatedAt: now,
      })
      .where(eq(autoRenewSettings.storeId, storeId));
    await skipNotifiedCycle(tx, storeId, "no_card", now);
    return current;
  });
  if (removed?.providerCustomerId && removed.providerPaymentProfileId)
    await removeCard({
      providerCustomerId: removed.providerCustomerId,
      providerPaymentProfileId: removed.providerPaymentProfileId,
    }).catch((err) => console.warn("[plano] falha ao remover cartão", err));
}

export type FirstSubscriptionResult = {
  paymentId: string;
  status: PaymentRow["status"];
};

/**
 * Primeira assinatura, antes de existir a loja (§5.4.1): cadastra o cartão, cria o pagamento da usuária
 * (com o cupom, se houver) e cobra o plano na hora. Aprovado → ela cria a loja e os créditos entram nela.
 * Cupom inválido → OrdersError `invalid_coupon` antes de qualquer cobrança.
 */
export async function startFirstSubscription(input: {
  userId: string;
  email: string;
  packKey: string;
  card: CardTokenInput;
  coupon: string | null;
  statementDescriptor: string;
}): Promise<FirstSubscriptionResult> {
  const pack = findCreditPack(input.packKey);
  if (!pack) throw new OrdersError("invalid_input", "Plano inválido.");
  // Confere o cupom antes de mexer no cartão (o pagamento confere de novo).
  if (input.coupon?.trim()) {
    const check = await checkCouponForUser(input.userId, input.coupon);
    if (!check.ok) throw new OrdersError("invalid_coupon", check.message);
  }
  const saved = await registerCard({
    ownerKey: `user-${input.userId}`,
    email: input.email,
    existingCustomerId: null,
    card: input.card,
    statementDescriptor: input.statementDescriptor,
  });
  const payment = await createUserSubscriptionPayment(
    input.userId,
    pack.key,
    saved,
    input.coupon,
  );
  const res = await submitPlanCharge(payment, {
    providerCustomerId: saved.providerCustomerId,
    providerPaymentProfileId: saved.providerPaymentProfileId,
  });
  return {
    paymentId: payment.id,
    status: res?.payment.status ?? "pending",
  };
}

interface PendingCharge {
  payment: PaymentRow;
  card: { providerCustomerId: string; providerPaymentProfileId: string };
  firstPayment: boolean;
}

export type AutoRenewTickResult =
  | "none"
  | "notified"
  | "renotified"
  | "skipped"
  | "charging";

/** Uma loja: decide e grava numa transação; a chamada ao provedor sai depois do commit. */
export async function autoRenewTick(
  storeId: string,
  now = new Date(),
): Promise<{ result: AutoRenewTickResult; charge: PendingCharge | null }> {
  const { result, charge, jobs } = await getSystemDb().transaction(
    async (tx) => {
      const store = await lockStore(tx, storeId);
      const [storeRow] = await tx
        .select({ status: stores.status, closedAt: stores.closedAt })
        .from(stores)
        .where(eq(stores.id, storeId));
      const [settings] = await tx
        .select()
        .from(autoRenewSettings)
        .where(eq(autoRenewSettings.storeId, storeId))
        .for("update");
      const [open] = await tx
        .select()
        .from(autoRenewCycles)
        .where(
          and(
            eq(autoRenewCycles.storeId, storeId),
            inArray(autoRenewCycles.status, [
              ...OPEN_AUTO_RENEW_CYCLE_STATUSES,
            ]),
          ),
        )
        .for("update");
      const active = storeRow?.status === "active" && !storeRow.closedAt;
      const state = settingsState(settings ?? null, active);
      const tick = decideAutoRenewTick({
        settings: state,
        openCycle: open
          ? {
              status: open.status as "notified" | "charging",
              notifiedAt: open.notifiedAt,
              noticeSentAt: open.noticeSentAt,
              chargeAfter: open.chargeAfter,
            }
          : null,
        now,
      });
      const jobs: QueuedJob[] = [];
      switch (tick.action) {
        case "none":
          return { result: "none" as const, charge: null, jobs };
        case "notify": {
          const pack = state.pack as CreditPack;
          const [cycle] = await tx
            .insert(autoRenewCycles)
            .values({
              storeId,
              status: "notified",
              packKey: pack.key,
              credits: pack.credits,
              amountCents: pack.priceCents,
              availableAtNotice: availableCredits(store),
              notifiedAt: now,
              chargeAfter: tick.chargeAfter,
            })
            .returning({ id: autoRenewCycles.id });
          if (!cycle) throw new Error("falha ao abrir o ciclo da mensalidade");
          jobs.push(
            job("notify.seller", {
              storeId,
              kind: "auto_renew_notice",
              autoRenewCycleId: cycle.id,
            }),
          );
          return { result: "notified" as const, charge: null, jobs };
        }
        case "renotify": {
          const cycle = open as AutoRenewCycleRow;
          await tx
            .update(autoRenewCycles)
            .set({ notifiedAt: now, chargeAfter: tick.chargeAfter })
            .where(eq(autoRenewCycles.id, cycle.id));
          jobs.push(
            job("notify.seller", {
              storeId,
              kind: "auto_renew_notice",
              autoRenewCycleId: cycle.id,
            }),
          );
          return { result: "renotified" as const, charge: null, jobs };
        }
        case "skip": {
          await skipNotifiedCycle(tx, storeId, tick.reason, now);
          return { result: "skipped" as const, charge: null, jobs };
        }
        case "charge": {
          const cycle = open as AutoRenewCycleRow;
          const s = settings as AutoRenewSettingsRow;
          const pack = state.pack as CreditPack;
          const [payment] = await tx
            .insert(payments)
            .values({
              storeId,
              packKey: pack.key,
              credits: pack.credits,
              amountCents: pack.priceCents,
              source: "auto_renewal",
            })
            .returning();
          if (!payment)
            throw new Error("falha ao criar o pagamento da mensalidade");
          await tx
            .update(autoRenewCycles)
            .set({
              status: "charging",
              paymentId: payment.id,
              chargedAt: now,
              packKey: pack.key,
              credits: pack.credits,
              amountCents: pack.priceCents,
            })
            .where(eq(autoRenewCycles.id, cycle.id));
          const [previous] = await tx
            .select({ id: autoRenewCycles.id })
            .from(autoRenewCycles)
            .where(
              and(
                eq(autoRenewCycles.storeId, storeId),
                eq(autoRenewCycles.status, "succeeded"),
              ),
            )
            .limit(1);
          return {
            result: "charging" as const,
            charge: {
              payment,
              card: {
                providerCustomerId: s.providerCustomerId as string,
                providerPaymentProfileId: s.providerPaymentProfileId as string,
              },
              firstPayment: !previous,
            },
            jobs,
          };
        }
      }
    },
  );
  await dispatchJobs(jobs);
  return { result, charge };
}

/**
 * Envia a mensalidade ao provedor (idempotente: chave = id do pagamento). Erro de rede deixa o ciclo
 * "cobrando"; a conciliação repete a MESMA chamada, que o provedor não duplica.
 */
export async function submitAutoRenewCharge(
  charge: PendingCharge,
): Promise<PaymentUpdateResult | null> {
  const res = await chargeSavedCard(charge);
  await getSystemDb()
    .update(payments)
    .set({ providerPreferenceId: res.providerOrderId })
    .where(eq(payments.id, charge.payment.id));
  return res.update ? applyPaymentUpdate(res.update) : null;
}

/**
 * Ciclos "cobrando" sem resposta: sem order no provedor → reenvia (mesma chave); com order há mais de
 * 30 min → consulta o status (webhook perdido).
 */
export async function reconcileAutoRenewCharges(
  now = new Date(),
): Promise<number> {
  const db = getSystemDb();
  const rows = await db
    .select({
      cycle: autoRenewCycles,
      payment: payments,
      settings: autoRenewSettings,
    })
    .from(autoRenewCycles)
    .innerJoin(payments, eq(payments.id, autoRenewCycles.paymentId))
    .innerJoin(
      autoRenewSettings,
      eq(autoRenewSettings.storeId, autoRenewCycles.storeId),
    )
    .where(eq(autoRenewCycles.status, "charging"));
  let handled = 0;
  for (const { cycle, payment, settings } of rows) {
    try {
      if (payment.status !== "pending") {
        // Pagamento já resolvido mas ciclo ficou aberto (falha entre passos): reaplica.
        await applyPaymentUpdate({
          paymentId: payment.id,
          status: payment.status,
          providerPaymentId: payment.providerPaymentId,
          paidAmountCents: null,
        });
        handled++;
        continue;
      }
      if (!payment.providerPreferenceId) {
        if (!settings.providerCustomerId || !settings.providerPaymentProfileId)
          continue;
        await submitAutoRenewCharge({
          payment,
          card: {
            providerCustomerId: settings.providerCustomerId,
            providerPaymentProfileId: settings.providerPaymentProfileId,
          },
          firstPayment: false,
        });
        handled++;
        continue;
      }
      const since = cycle.chargedAt ?? cycle.createdAt;
      if (
        now.getTime() - since.getTime() <
        AUTO_RENEW_RECONCILE_MINUTES * 60_000
      )
        continue;
      const update = await fetchRecurringOrder(payment.providerPreferenceId);
      if (update) {
        await applyPaymentUpdate(update);
        handled++;
      }
    } catch (err) {
      console.error(`[plano] conciliação do ciclo ${cycle.id} falhou`, err);
    }
  }
  return handled;
}

/**
 * Cobranças do plano feitas na hora (assinatura, troca, reativação) sem resposta há 30 min (até 7 dias):
 * sem order no provedor (a chamada falhou) → reenvia com a mesma chave; com order → consulta o status
 * (webhook perdido).
 */
export async function reconcilePlanCharges(now = new Date()): Promise<number> {
  const db = getSystemDb();
  const cutoff = new Date(
    now.getTime() - AUTO_RENEW_RECONCILE_MINUTES * 60_000,
  );
  const oldest = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
  const rows = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.source, "subscription"),
        eq(payments.status, "pending"),
        lt(payments.createdAt, cutoff),
        gte(payments.createdAt, oldest),
      ),
    );
  let handled = 0;
  for (const payment of rows) {
    try {
      if (!payment.providerPreferenceId) {
        const [settings] = payment.storeId
          ? await db
              .select()
              .from(autoRenewSettings)
              .where(eq(autoRenewSettings.storeId, payment.storeId))
          : [];
        const card =
          paymentCard(payment) ??
          (settings?.providerCustomerId && settings.providerPaymentProfileId
            ? {
                providerCustomerId: settings.providerCustomerId,
                providerPaymentProfileId: settings.providerPaymentProfileId,
              }
            : null);
        if (!card) continue;
        await submitPlanCharge(payment, card);
        handled++;
        continue;
      }
      const update = await fetchRecurringOrder(payment.providerPreferenceId);
      if (update) {
        await applyPaymentUpdate(update);
        handled++;
      }
    } catch (err) {
      console.error(
        `[plano] conciliação do pagamento ${payment.id} falhou`,
        err,
      );
    }
  }
  return handled;
}

/** Varredura do worker (`cron.auto-renew`): todas as lojas com plano ativo ou ciclo aberto. */
export async function runAutoRenewSweep(now = new Date()): Promise<{
  notified: number;
  skipped: number;
  charged: number;
  reconciled: number;
}> {
  const db = getSystemDb();
  const enabled = await db
    .select({ storeId: autoRenewSettings.storeId })
    .from(autoRenewSettings)
    .where(eq(autoRenewSettings.enabled, true));
  const open = await db
    .select({ storeId: autoRenewCycles.storeId })
    .from(autoRenewCycles)
    .where(
      inArray(autoRenewCycles.status, [...OPEN_AUTO_RENEW_CYCLE_STATUSES]),
    );
  const ids = [...new Set([...enabled, ...open].map((r) => r.storeId))];
  const counts = { notified: 0, skipped: 0, charged: 0, reconciled: 0 };
  for (const storeId of ids) {
    try {
      const { result, charge } = await autoRenewTick(storeId, now);
      if (result === "notified" || result === "renotified") counts.notified++;
      if (result === "skipped") counts.skipped++;
      if (charge) {
        counts.charged++;
        await submitAutoRenewCharge(charge).catch((err) =>
          console.error(
            `[plano] cobrança ${charge.payment.id} sem resposta; a conciliação repete`,
            err,
          ),
        );
      }
    } catch (err) {
      console.error(`[plano] loja ${storeId} falhou`, err);
    }
  }
  counts.reconciled =
    (await reconcileAutoRenewCharges(now)) + (await reconcilePlanCharges(now));
  return counts;
}
