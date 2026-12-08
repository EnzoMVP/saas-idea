// Mês grátis por convite (spec §5.4.4). O dono cria um convite por vendedora no admin; ela usa o link, cria a loja
// sem pagar e o mês grátis (com créditos) começa quando a loja fica pronta. No fim, sem assinatura, sai o que
// sobrou dos créditos do convite: a loja continua no ar e os pedidos novos ficam em espera até ela assinar.

import { randomBytes } from "node:crypto";
import { type Db, getSystemDb, schema, type Tx } from "@capaki/db";
import {
  availableCredits,
  dueTrialReminder,
  isStoreReadyForTrial,
  isTrialInviteOpen,
  TRIAL_CREDITS,
  type TrialInviteStatus,
  trialCreditsToRemove,
  trialDaysLeft,
  trialEnd,
  trialInviteExpiry,
  trialInviteStatus,
} from "@capaki/domain";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { dispatchJobs, type QueuedJob } from "./jobs";
import { addTrialCredits, removeTrialCredits } from "./ledger";
import { sendEmail, simpleEmailHtml } from "./notify/email";
import { promoteHeldOrders } from "./transitions";

const { trialInvites, stores, products, payments, orders } = schema;

type InviteRow = typeof trialInvites.$inferSelect;

/** Link secreto: 12 caracteres aleatórios (72 bits), seguros na URL. */
export function newTrialInviteToken(): string {
  return randomBytes(9).toString("base64url");
}

export function isTrialInviteToken(raw: string): boolean {
  return /^[A-Za-z0-9_-]{12}$/.test(raw);
}

export async function createTrialInvite(input: {
  name: string;
  createdBy: string;
  now?: Date;
}): Promise<{ id: string; token: string }> {
  const now = input.now ?? new Date();
  const token = newTrialInviteToken();
  const [row] = await getSystemDb()
    .insert(trialInvites)
    .values({
      token,
      name: input.name,
      createdBy: input.createdBy,
      expiresAt: trialInviteExpiry(now),
      trialCredits: TRIAL_CREDITS,
      createdAt: now,
    })
    .returning({ id: trialInvites.id });
  if (!row) throw new Error("falha ao criar o convite");
  return { id: row.id, token };
}

/** Cancela um convite que ainda não começou. */
export async function revokeTrialInvite(
  id: string,
  now: Date = new Date(),
): Promise<boolean> {
  const rows = await getSystemDb()
    .update(trialInvites)
    .set({ revokedAt: now })
    .where(
      and(
        eq(trialInvites.id, id),
        isNull(trialInvites.startedAt),
        isNull(trialInvites.revokedAt),
      ),
    )
    .returning({ id: trialInvites.id });
  return rows.length > 0;
}

export type PublicInviteState = "open" | "used" | "closed";

/** Para a página do link (`/convite/{token}`): só o necessário, sem dados de ninguém. */
export async function findTrialInviteForLink(
  token: string,
  now: Date = new Date(),
): Promise<{ state: PublicInviteState; expiresAt: Date } | null> {
  if (!isTrialInviteToken(token)) return null;
  const [row] = await getSystemDb()
    .select()
    .from(trialInvites)
    .where(eq(trialInvites.token, token))
    .limit(1);
  if (!row) return null;
  const expiresAt = row.expiresAt;
  // Já virou mês grátis: "já usado" (não "venceu"), para quem recebeu o link repassado.
  if (row.startedAt) return { state: "used", expiresAt };
  if (!isTrialInviteOpen(row, now)) return { state: "closed", expiresAt };
  return { state: row.claimedByUserId ? "used" : "open", expiresAt };
}

export type ClaimResult =
  | { ok: true; inviteId: string }
  | {
      ok: false;
      reason: "not_found" | "closed" | "used" | "already_paid";
      message: string;
    };

const CLAIM_MESSAGES = {
  not_found: "Esse convite não existe. Confira o link que você recebeu.",
  closed:
    "Esse convite venceu ou foi cancelado. Fale com a Capricha para receber um novo.",
  used: "Esse convite já foi usado por outra conta.",
  already_paid:
    "Sua loja já tem um plano pago: o convite de mês grátis é só para lojas novas.",
} as const;

/**
 * Liga o convite à conta de quem abriu o link (uso único). Se ela já tem loja (sem plano pago e sem outro mês
 * grátis), liga também à loja e, se a loja já estiver pronta, o mês grátis começa na hora.
 */
export async function claimTrialInvite(input: {
  userId: string;
  token: string;
  now?: Date;
}): Promise<ClaimResult> {
  const now = input.now ?? new Date();
  const fail = (reason: keyof typeof CLAIM_MESSAGES): ClaimResult => ({
    ok: false,
    reason,
    message: CLAIM_MESSAGES[reason],
  });
  if (!isTrialInviteToken(input.token)) return fail("not_found");
  const db = getSystemDb();
  const result = await db.transaction(async (tx): Promise<ClaimResult> => {
    const [invite] = await tx
      .select()
      .from(trialInvites)
      .where(eq(trialInvites.token, input.token))
      .for("update");
    if (!invite) return fail("not_found");
    if (invite.claimedByUserId && invite.claimedByUserId !== input.userId)
      return fail("used");
    if (!isTrialInviteOpen(invite, now)) return fail("closed");

    const [store] = await tx
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.ownerUserId, input.userId));
    if (store) {
      if (await storeHasApprovedPayment(tx, store.id))
        return fail("already_paid");
      const [started] = await tx
        .select({ id: trialInvites.id })
        .from(trialInvites)
        .where(
          and(
            eq(trialInvites.storeId, store.id),
            isNotNull(trialInvites.startedAt),
          ),
        );
      if (started) return fail("already_paid");
    }
    await tx
      .update(trialInvites)
      .set({
        claimedByUserId: input.userId,
        claimedAt: invite.claimedAt ?? now,
        ...(store ? { storeId: store.id } : {}),
        updatedAt: now,
      })
      .where(eq(trialInvites.id, invite.id));
    return { ok: true, inviteId: invite.id };
  });
  if (result.ok) {
    const [store] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.ownerUserId, input.userId));
    if (store) await startTrialIfReady(store.id, now);
  }
  return result;
}

/** Convite usado por esta conta e ainda aberto, sem loja: libera criar a loja sem pagar. */
export async function openTrialInviteForUser(
  userId: string,
  now: Date = new Date(),
): Promise<{ id: string; expiresAt: Date } | null> {
  const rows = await getSystemDb()
    .select()
    .from(trialInvites)
    .where(
      and(
        eq(trialInvites.claimedByUserId, userId),
        isNull(trialInvites.storeId),
      ),
    )
    .orderBy(desc(trialInvites.claimedAt));
  const open = rows.find((r) => isTrialInviteOpen(r, now));
  return open ? { id: open.id, expiresAt: open.expiresAt } : null;
}

/**
 * Dentro da criação da loja (transação da usuária, `withUser`): trava o convite aberto que ela usou. null se não
 * houver. A política `trial_invites_claimant` só mostra os convites dela.
 */
export async function lockOpenTrialInvite(
  tx: Tx,
  userId: string,
  now: Date,
): Promise<InviteRow | null> {
  const rows = await tx
    .select()
    .from(trialInvites)
    .where(
      and(
        eq(trialInvites.claimedByUserId, userId),
        isNull(trialInvites.storeId),
        isNull(trialInvites.startedAt),
        isNull(trialInvites.revokedAt),
        gt(trialInvites.expiresAt, now),
      ),
    )
    .orderBy(desc(trialInvites.claimedAt))
    .limit(1)
    .for("update");
  return rows[0] ?? null;
}

async function storeHasApprovedPayment(tx: Tx | Db, storeId: string) {
  const [row] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.storeId, storeId), eq(payments.status, "approved")))
    .limit(1);
  return Boolean(row);
}

/**
 * Começa o mês grátis se a loja tem um convite aberto e já está pronta (produto + fim do tutorial ou etapa "Loja no
 * ar"). Credita os créditos do convite e libera pedidos em espera. Chamar depois de concluir o tutorial, marcar a etapa
 * ou criar produto. Idempotente.
 */
export async function startTrialIfReady(
  storeId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const db = getSystemDb();
  const { started, jobs } = await db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(trialInvites)
      .where(
        and(eq(trialInvites.storeId, storeId), isNull(trialInvites.startedAt)),
      )
      .orderBy(desc(trialInvites.claimedAt))
      .limit(1)
      .for("update");
    if (!invite || !isTrialInviteOpen(invite, now))
      return { started: false, jobs: [] as QueuedJob[] };
    const [store] = await tx
      .select({ onboarding: stores.onboarding, tour: stores.tour })
      .from(stores)
      .where(eq(stores.id, storeId));
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.storeId, storeId))
      .limit(1);
    const ready = isStoreReadyForTrial({
      hasProduct: Boolean(product),
      publishedDone: Boolean(store?.onboarding?.publishedDone),
      tourCompleted: Boolean(store?.tour?.completedAt),
    });
    if (!ready || (await storeHasApprovedPayment(tx, storeId)))
      return { started: false, jobs: [] as QueuedJob[] };
    await tx
      .update(trialInvites)
      .set({ startedAt: now, endsAt: trialEnd(now), updatedAt: now })
      .where(eq(trialInvites.id, invite.id));
    await addTrialCredits(tx, storeId, invite.trialCredits);
    const promoted = await promoteHeldOrders(tx, storeId, now);
    return { started: true, jobs: promoted.jobs };
  });
  await dispatchJobs(jobs);
  return started;
}

export interface StoreTrialView {
  status: TrialInviteStatus;
  /** Prazo para a loja ficar pronta (antes de começar). */
  expiresAt: Date;
  startedAt: Date | null;
  endsAt: Date | null;
  daysLeft: number | null;
  credits: number;
}

/** Mês grátis da loja para o painel (o convite mais recente ligado a ela), ou null. */
export async function getStoreTrial(
  storeId: string,
  now: Date = new Date(),
): Promise<StoreTrialView | null> {
  const db = getSystemDb();
  const rows = await db
    .select()
    .from(trialInvites)
    .where(eq(trialInvites.storeId, storeId))
    .orderBy(
      sql`${trialInvites.startedAt} desc nulls last`,
      desc(trialInvites.claimedAt),
    )
    .limit(1);
  const invite = rows[0];
  if (!invite) return null;
  const subscribed = await storeHasApprovedPayment(db, storeId);
  return {
    status: trialInviteStatus(invite, now, subscribed),
    expiresAt: invite.expiresAt,
    startedAt: invite.startedAt,
    endsAt: invite.endsAt,
    daysLeft: invite.endsAt ? trialDaysLeft(invite.endsAt, now) : null,
    credits: invite.trialCredits,
  };
}

export interface AdminTrialInvite {
  id: string;
  token: string;
  name: string;
  status: TrialInviteStatus;
  createdAt: Date;
  expiresAt: Date;
  claimedAt: Date | null;
  startedAt: Date | null;
  endsAt: Date | null;
  daysLeft: number | null;
  email: string | null;
  store: {
    id: string;
    name: string;
    slug: string;
    stepsDone: number;
    hasProduct: boolean;
  } | null;
  /** Pedidos recebidos pela loja desde que o convite foi usado. */
  orders: number;
}

const ONBOARDING_KEYS = [
  "storeDone",
  "materialsDone",
  "coversDone",
  "productDone",
  "layoutDone",
  "fontsDone",
  "testSheetDone",
  "publishedDone",
] as const;

/** Lista do admin: todos os convites, mais recentes primeiro, com a loja e o andamento. */
export async function listTrialInvites(
  now: Date = new Date(),
): Promise<AdminTrialInvite[]> {
  const db = getSystemDb();
  const rows = await db
    .select()
    .from(trialInvites)
    .orderBy(desc(trialInvites.createdAt));
  const storeIds = rows.map((r) => r.storeId).filter((v): v is string => !!v);
  const userIds = rows
    .map((r) => r.claimedByUserId)
    .filter((v): v is string => !!v);
  const [storeRows, productRows, paidRows, orderRows, userRows] =
    storeIds.length || userIds.length
      ? await Promise.all([
          storeIds.length
            ? db
                .select({
                  id: stores.id,
                  name: stores.name,
                  slug: stores.slug,
                  onboarding: stores.onboarding,
                })
                .from(stores)
                .where(inArray(stores.id, storeIds))
            : [],
          storeIds.length
            ? db
                .selectDistinct({ storeId: products.storeId })
                .from(products)
                .where(inArray(products.storeId, storeIds))
            : [],
          storeIds.length
            ? db
                .selectDistinct({ storeId: payments.storeId })
                .from(payments)
                .where(
                  and(
                    inArray(payments.storeId, storeIds),
                    eq(payments.status, "approved"),
                  ),
                )
            : [],
          storeIds.length
            ? db
                .select({ storeId: orders.storeId, n: count() })
                .from(orders)
                .where(inArray(orders.storeId, storeIds))
                .groupBy(orders.storeId)
            : [],
          userIds.length
            ? db.execute<{ id: string; email: string }>(
                sql`select id, email from "user" where id in ${userIds}`,
              )
            : [],
        ])
      : [[], [], [], [], []];
  const storeById = new Map(storeRows.map((s) => [s.id, s]));
  const withProduct = new Set(productRows.map((p) => p.storeId));
  const paid = new Set(paidRows.map((p) => p.storeId));
  const ordersBy = new Map(orderRows.map((o) => [o.storeId, Number(o.n)]));
  const emailBy = new Map(
    [...(userRows as Iterable<{ id: string; email: string }>)].map((u) => [
      u.id,
      u.email,
    ]),
  );
  return rows.map((r) => {
    const s = r.storeId ? storeById.get(r.storeId) : undefined;
    return {
      id: r.id,
      token: r.token,
      name: r.name,
      status: trialInviteStatus(
        r,
        now,
        Boolean(r.storeId && paid.has(r.storeId)),
      ),
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      claimedAt: r.claimedAt,
      startedAt: r.startedAt,
      endsAt: r.endsAt,
      daysLeft: r.endsAt ? trialDaysLeft(r.endsAt, now) : null,
      email: r.claimedByUserId
        ? (emailBy.get(r.claimedByUserId) ?? null)
        : null,
      store: s
        ? {
            id: s.id,
            name: s.name,
            slug: s.slug,
            stepsDone: ONBOARDING_KEYS.filter((k) => s.onboarding?.[k]).length,
            hasProduct: withProduct.has(s.id),
          }
        : null,
      orders: s ? (ordersBy.get(s.id) ?? 0) : 0,
    };
  });
}

/** Contas que usaram um convite: ficam fora da reconquista (§5.4.3), que oferece desconto a quem não assinou. */
export async function invitedUserIds(userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await getSystemDb()
    .selectDistinct({ userId: trialInvites.claimedByUserId })
    .from(trialInvites)
    .where(inArray(trialInvites.claimedByUserId, userIds));
  return new Set(rows.map((r) => r.userId).filter((v): v is string => !!v));
}

export function trialReminderEmail(input: {
  step: number;
  endsAt: Date;
  storeName: string;
  credits: number;
}): { subject: string; title: string; body: string } {
  const day = input.endsAt.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
  if (input.step >= 2)
    return {
      subject: "Seu mês grátis na Capricha acaba amanhã",
      title: "Seu mês grátis acaba amanhã",
      body: `O mês grátis da ${input.storeName} termina em ${day}. Para continuar recebendo pedidos, escolha seu plano: leva um minuto e os créditos entram na hora.\n\nSe não assinar, a loja continua no ar, mas os pedidos novos ficam em espera até você escolher um plano.`,
    };
  return {
    subject: "Falta uma semana do seu mês grátis na Capricha",
    title: "Falta uma semana do seu mês grátis",
    body: `O mês grátis da ${input.storeName} termina em ${day}. Escolha seu plano antes para não deixar nenhum pedido esperando. O que sobrar dos ${input.credits} créditos do convite continua com você se assinar até lá.`,
  };
}

async function ownerEmailOf(storeId: string): Promise<string | null> {
  const rows = await getSystemDb().execute<{ email: string }>(
    sql`select u.email from stores s join "user" u on u.id = s.owner_user_id where s.id = ${storeId} limit 1`,
  );
  return rows[0]?.email ?? null;
}

export interface TrialRunResult {
  reminded: number;
  ended: number;
}

/** Tarefa do worker (de hora em hora): lembretes antes do fim e o fim do mês grátis. */
export async function runTrials(input: {
  appUrl: string;
  now?: Date;
}): Promise<TrialRunResult> {
  const now = input.now ?? new Date();
  const db = getSystemDb();
  const running = await db
    .select({ invite: trialInvites, storeName: stores.name })
    .from(trialInvites)
    .innerJoin(stores, eq(stores.id, trialInvites.storeId))
    .where(
      and(isNotNull(trialInvites.startedAt), isNull(trialInvites.endedAt)),
    );
  let reminded = 0;
  let ended = 0;
  for (const { invite, storeName } of running) {
    if (!invite.storeId || !invite.endsAt) continue;
    const storeId = invite.storeId;
    const subscribed = await storeHasApprovedPayment(db, storeId);
    if (now.getTime() >= invite.endsAt.getTime()) {
      await db.transaction(async (tx) => {
        const [locked] = await tx
          .select()
          .from(trialInvites)
          .where(
            and(eq(trialInvites.id, invite.id), isNull(trialInvites.endedAt)),
          )
          .for("update");
        if (!locked) return;
        if (!subscribed) {
          const [s] = await tx
            .select({
              balance: stores.creditBalance,
              reserved: stores.creditReserved,
            })
            .from(stores)
            .where(eq(stores.id, storeId))
            .for("update");
          const n = s
            ? trialCreditsToRemove(availableCredits(s), locked.trialCredits)
            : 0;
          if (n > 0) await removeTrialCredits(tx, storeId, n);
        }
        await tx
          .update(trialInvites)
          .set({ endedAt: now, updatedAt: now })
          .where(eq(trialInvites.id, invite.id));
      });
      ended++;
      continue;
    }
    if (subscribed) continue;
    const step = dueTrialReminder(invite.endsAt, invite.remindedStep, now);
    if (!step) continue;
    // Reserva antes de enviar (duas execuções não mandam o mesmo lembrete).
    const reserved = await db
      .update(trialInvites)
      .set({ remindedStep: step, updatedAt: now })
      .where(
        and(
          eq(trialInvites.id, invite.id),
          lte(trialInvites.remindedStep, step - 1),
        ),
      )
      .returning({ id: trialInvites.id });
    if (reserved.length === 0) continue;
    const to = await ownerEmailOf(storeId);
    if (!to) continue;
    const mail = trialReminderEmail({
      step,
      endsAt: invite.endsAt,
      storeName,
      credits: invite.trialCredits,
    });
    const url = `${input.appUrl.replace(/\/$/, "")}/painel/creditos#plano`;
    try {
      await sendEmail({
        to,
        subject: mail.subject,
        text: `${mail.body}\n\nEscolher meu plano: ${url}`,
        html: simpleEmailHtml({
          title: mail.title,
          body: mail.body,
          actionLabel: "Escolher meu plano",
          actionUrl: url,
        }),
      });
      reminded++;
    } catch (err) {
      // Devolve a reserva para tentar na próxima rodada.
      await db
        .update(trialInvites)
        .set({ remindedStep: invite.remindedStep })
        .where(eq(trialInvites.id, invite.id));
      throw err;
    }
  }
  return { reminded, ended };
}
