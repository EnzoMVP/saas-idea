// Renovação automática de créditos (§5.5): configuração da vendedora, varredura do worker
// (avisar → esperar 24 h → cobrar) e conclusão do ciclo quando o pagamento é resolvido.
//
// Garantias contra cobrança dupla:
// - um ciclo aberto por loja (índice único parcial em auto_renew_cycles);
// - a decisão de cobrar e a criação do pagamento acontecem numa transação com a loja e o ciclo travados;
// - um pagamento por ciclo (índice único) e o id do pagamento é a chave de idempotência no provedor;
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
} from "@capaki/domain";
import { and, desc, eq, inArray } from "drizzle-orm";
import { OrdersError } from "../errors";
import { dispatchJobs, job, type QueuedJob } from "../jobs";
import { lockStore } from "../ledger";
import {
  applyPaymentUpdate,
  type PaymentRow,
  type PaymentUpdateResult,
} from "../payments";
import {
  type CardTokenInput,
  chargeSavedCard,
  fetchRecurringOrder,
  registerCard,
  removeCard,
} from "./provider";

export * from "./provider";
export * from "./settle";

const { autoRenewSettings, autoRenewCycles, payments, stores } = schema;

export type AutoRenewSettingsRow = typeof autoRenewSettings.$inferSelect;
export type AutoRenewCycleRow = typeof autoRenewCycles.$inferSelect;

export interface AutoRenewStatus {
  settings: AutoRenewSettingsRow | null;
  pack: CreditPack | null;
  /** Ligada, com cartão e pacote: vai renovar sozinha. */
  ready: boolean;
  /** Ciclo aberto (aviso dado ou cobrança em andamento). */
  openCycle: AutoRenewCycleRow | null;
  /** Último ciclo encerrado (para mostrar "renovado em…" ou "cobrança recusada"). */
  lastClosedCycle: AutoRenewCycleRow | null;
  /** Já houve compra aprovada (a opção do checkout só aparece na primeira). */
  approvedPurchases: number;
}

function settingsState(
  s: AutoRenewSettingsRow | null,
  storeActive = true,
): { enabled: boolean; hasCard: boolean; pack: CreditPack | null } {
  return {
    enabled: Boolean(s?.enabled) && storeActive,
    hasCard: Boolean(s?.providerPaymentProfileId && s.providerCustomerId),
    pack: s ? (findCreditPack(s.packKey) ?? null) : null,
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
    const approved = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.storeId, storeId),
          inArray(payments.status, ["approved", "refunded"]),
        ),
      )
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
      approvedPurchases: approved.length,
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
 * Liga/desliga pela vendedora. Desligar com aviso pendente cancela a cobrança agendada na hora;
 * uma cobrança já enviada ao provedor não é desfeita (os créditos entram normalmente).
 */
export async function setAutoRenewEnabled(
  storeId: string,
  enabled: boolean,
  packKey?: string,
  now = new Date(),
): Promise<void> {
  const pack = packKey ? findCreditPack(packKey) : undefined;
  if (packKey && !pack)
    throw new OrdersError("invalid_input", "Pacote de créditos inválido.");
  await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    const [current] = await tx
      .select()
      .from(autoRenewSettings)
      .where(eq(autoRenewSettings.storeId, storeId))
      .for("update");
    const key = pack?.key ?? current?.packKey;
    if (!key)
      throw new OrdersError(
        "invalid_input",
        "Escolha o pacote da renovação automática.",
      );
    await tx
      .insert(autoRenewSettings)
      .values({ storeId, enabled, packKey: key, disabledReason: null })
      .onConflictDoUpdate({
        target: autoRenewSettings.storeId,
        set: { enabled, packKey: key, disabledReason: null, updatedAt: now },
      });
    if (!enabled) await skipNotifiedCycle(tx, storeId, "disabled", now);
  });
}

/** Troca o pacote cobrado nas próximas renovações (vale também para um aviso já dado). */
export async function setAutoRenewPack(
  storeId: string,
  packKey: string,
  now = new Date(),
): Promise<void> {
  const pack = findCreditPack(packKey);
  if (!pack)
    throw new OrdersError("invalid_input", "Pacote de créditos inválido.");
  await getSystemDb().transaction(async (tx) => {
    await lockStore(tx, storeId);
    await tx
      .insert(autoRenewSettings)
      .values({ storeId, enabled: false, packKey: pack.key })
      .onConflictDoUpdate({
        target: autoRenewSettings.storeId,
        set: { packKey: pack.key, updatedAt: now },
      });
    // Aviso já dado mostra o pacote novo (o valor cobrado é sempre o do pacote no momento da cobrança).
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
}

/**
 * Cadastra (ou troca) o cartão da renovação. O token vem do MercadoPago.js no navegador.
 * Cadastrar o cartão liga a renovação (é para isso que ela cadastra).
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
    storeId: input.storeId,
    email: input.email,
    existingCustomerId: current?.providerCustomerId ?? null,
    card: input.card,
    statementDescriptor: input.statementDescriptor,
  });
  const packKey = current?.packKey ?? input.fallbackPackKey;
  if (!findCreditPack(packKey))
    throw new OrdersError("invalid_input", "Pacote de créditos inválido.");
  await withStore(input.storeId, (tx) =>
    tx
      .insert(autoRenewSettings)
      .values({
        storeId: input.storeId,
        enabled: true,
        packKey,
        ...saved,
        disabledReason: null,
      })
      .onConflictDoUpdate({
        target: autoRenewSettings.storeId,
        set: {
          enabled: true,
          ...saved,
          disabledReason: null,
          updatedAt: new Date(),
        },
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
      console.warn("[renovação] falha ao remover cartão antigo", err),
    );
}

/** Remove o cartão: a renovação fica desligada e o aviso pendente é cancelado. */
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
    }).catch((err) => console.warn("[renovação] falha ao remover cartão", err));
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
      const available = availableCredits(store);
      const tick = decideAutoRenewTick({
        settings: state,
        available,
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
              availableAtNotice: available,
              notifiedAt: now,
              chargeAfter: tick.chargeAfter,
            })
            .returning({ id: autoRenewCycles.id });
          if (!cycle) throw new Error("falha ao abrir o ciclo de renovação");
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
            throw new Error("falha ao criar o pagamento da renovação");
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
 * Envia a cobrança ao provedor (idempotente: chave = id do pagamento). Erro de rede deixa o ciclo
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
      console.error(`[renovação] conciliação do ciclo ${cycle.id} falhou`, err);
    }
  }
  return handled;
}

/** Varredura do worker (`cron.auto-renew`): todas as lojas com renovação ligada ou ciclo aberto. */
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
            `[renovação] cobrança ${charge.payment.id} sem resposta; a conciliação repete`,
            err,
          ),
        );
      }
    } catch (err) {
      console.error(`[renovação] loja ${storeId} falhou`, err);
    }
  }
  counts.reconciled = await reconcileAutoRenewCharges(now);
  return counts;
}
