import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, RUNTIME_ROLE, storeId, updatedAt } from "./_shared";
import { stores } from "./stores";

export const ADMIN_ACTIONS = ["suspend", "reactivate"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

/**
 * Registro das ações administrativas sobre lojas (suspender/reativar), com motivo.
 * Só o admin lê/escreve (conexão de sistema). RLS ligado sem política: o papel de runtime
 * (app_rt) não enxerga nenhuma linha. Ajustes de crédito ficam no `credit_ledger`.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    action: text("action").$type<AdminAction>().notNull(),
    reason: text("reason").notNull(),
    /** user id do admin. */
    actor: text("actor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("admin_audit_log_store_idx").on(t.storeId, t.createdAt)],
).enableRLS();

/**
 * Contatos de quem tocou em "Criar minha loja" ou num pacote: a primeira coisa do caminho é o e-mail e
 * o WhatsApp, antes da conta e do pagamento (§5.4.1), para remarketing de quem não terminou. Um por e-mail (o mais
 * recente vale). `userId` = a conta criada depois com o mesmo e-mail. Só o admin/sistema lê (sem política p/ app_rt).
 */
export const leads = pgTable(
  "leads",
  {
    id: id(),
    /** Minúsculo, sem espaços. */
    email: text("email").notNull(),
    /** Só dígitos com DDI (ex.: 5511999998888). */
    whatsapp: text("whatsapp").notNull(),
    /** Pacote escolhido quando deixou o contato (pode ser nulo). */
    packKey: text("pack_key"),
    /** De onde veio: "criar-loja" (botão "Criar minha loja") ou "pacote" (tocou num pacote). */
    source: text("source").notNull().default("criar-loja"),
    userId: text("user_id"),
    /** Reconquista (§5.4.3): último e-mail da sequência já enviado (0 = nenhum). */
    winbackStep: integer("winback_step").notNull().default(0),
    winbackSentAt: timestamp("winback_sent_at", { withTimezone: true }),
    /** Desconto do primeiro mês vale até aqui (renovado pelos e-mails da oferta). */
    offerExpiresAt: timestamp("offer_expires_at", { withTimezone: true }),
    /** Pediu para não receber mais e-mails. */
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("leads_email_key").on(t.email),
    index("leads_created_idx").on(t.createdAt),
  ],
).enableRLS();

/**
 * Cupons de criadoras de conteúdo (§5.4.2): na primeira compra de uma pessoa, +`bonusCredits` créditos em
 * qualquer pacote. O admin cadastra e desativa (o código não muda: os pagamentos guardam o código).
 * Só o admin/sistema lê (sem política p/ app_rt).
 */
export const creatorCoupons = pgTable(
  "creator_coupons",
  {
    id: id(),
    /** Maiúsculas e números (`normalizeCouponCode`), ex.: MARI10. */
    code: text("code").notNull(),
    creatorName: text("creator_name").notNull(),
    bonusCredits: integer("bonus_credits").notNull().default(10),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("creator_coupons_code_key").on(t.code)],
).enableRLS();

/**
 * Avisos ao dono da plataforma já enviados (spec §9): assinatura nova, cancelamento, cobrança recusada.
 * A chave identifica o evento (ex.: `nova:{paymentId}`): cada um sai uma vez só. Só o sistema lê.
 */
export const ownerAlerts = pgTable("owner_alerts", {
  key: text("key").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * Erros do servidor (site e worker) para o aviso por e-mail ao dono (spec §9). Um resumo sai a cada 10 min com o
 * que ainda não foi avisado (`notifiedAt` nulo); apagados depois de 30 dias. Só o sistema lê.
 */
export const errorEvents = pgTable(
  "error_events",
  {
    id: id(),
    /** "web" ou "worker". */
    source: text("source").notNull(),
    /** Rota (site) ou nome da tarefa (worker). */
    location: text("location").notNull(),
    message: text("message").notNull(),
    detail: text("detail"),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("error_events_pending_idx")
      .on(t.createdAt)
      .where(sql`notified_at is null`),
  ],
).enableRLS();

/**
 * Convites de mês grátis (spec §5.4.4): um por vendedora, de uso único. O dono cria no admin e manda o link
 * `/convite/{token}`. Quem usa o link fica em `claimedByUserId` e cria a loja sem pagar (`storeId`); o mês grátis
 * começa quando a loja fica pronta (`startedAt`/`endsAt`, com os créditos `trial_credit`), até o prazo `expiresAt`.
 * O sistema/admin lê tudo; a usuária só vê e liga à loja o convite que ela usou (contexto `app.user_id`).
 */
export const trialInvites = pgTable(
  "trial_invites",
  {
    id: id(),
    /** Parte secreta do link (aleatória, sem adivinhação). */
    token: text("token").notNull(),
    /** Para quem é (ex.: "Mari, ateliê de BH"); só o dono vê. */
    name: text("name").notNull(),
    /** user id do admin que criou. */
    createdBy: text("created_by").notNull(),
    /** Prazo para a loja ficar pronta (criação + 7 dias). */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    claimedByUserId: text("claimed_by_user_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    storeId: uuid("store_id").references(() => stores.id, {
      onDelete: "set null",
    }),
    trialCredits: integer("trial_credits").notNull().default(80),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /** Fim já processado pelo worker (créditos que sobraram retirados, ou nada se assinou). */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** Último lembrete enviado (0 nenhum, 1 uma semana antes, 2 último dia). */
    remindedStep: integer("reminded_step").notNull().default(0),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("trial_invites_token_key").on(t.token),
    // Um mês grátis por loja.
    uniqueIndex("trial_invites_store_started_key")
      .on(t.storeId)
      .where(sql`started_at IS NOT NULL`),
    index("trial_invites_claimed_idx").on(t.claimedByUserId),
    index("trial_invites_running_idx")
      .on(t.endsAt)
      .where(sql`started_at IS NOT NULL AND ended_at IS NULL`),
    pgPolicy("trial_invites_claimant", {
      for: "all",
      to: RUNTIME_ROLE,
      using: sql.raw(
        "claimed_by_user_id = nullif(current_setting('app.user_id', true), '')",
      ),
      withCheck: sql.raw(
        "claimed_by_user_id = nullif(current_setting('app.user_id', true), '')",
      ),
    }),
  ],
).enableRLS();
