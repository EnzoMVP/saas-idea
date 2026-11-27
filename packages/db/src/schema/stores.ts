import type { CreditEntryKind, SubscriptionStatus } from "@capaki/domain";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  createdAt,
  id,
  RUNTIME_ROLE,
  storeId,
  tenantPolicy,
  updatedAt,
} from "./_shared";

export interface OnboardingState {
  storeDone: boolean;
  materialsDone: boolean;
  productDone: boolean;
  /** Antigo (etapa de opções saiu do guia: as opções vêm dos materiais). Só leitura de dados velhos. */
  optionsDone?: boolean;
  coversDone: boolean;
  layoutDone: boolean;
  fontsDone: boolean;
  testSheetDone: boolean;
  publishedDone: boolean;
}

/**
 * Tutorial guiado obrigatório do painel (spec §6.2.1). `null` = loja sem tutorial (criadas antes dele
 * ou por seed). Etapas validadas pelo banco (materiais, capas, produto...) não ficam aqui: só as
 * confirmadas por clique (`acked`) e as opcionais puladas (`skipped`).
 */
export interface TourState {
  acked: string[];
  skipped: string[];
  /** ISO 8601; preenchido ao concluir. */
  completedAt: string | null;
  /**
   * "Rever tutorial" (§6.2.1): passeio opcional de quem já concluiu. Toda etapa avança por "Próximo"
   * e dá para sair a qualquer momento (não bloqueia o painel).
   */
  replay?: boolean;
}

/** Loja da vendedora. Uma loja por usuária. */
export const stores = pgTable(
  "stores",
  {
    id: id(),
    /** id do usuário do Better Auth (tabela `user`). */
    ownerUserId: text("owner_user_id").notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    /** Só dígitos, com DDI (ex.: 5511999998888). Usado para montar links wa.me. */
    whatsapp: text("whatsapp").notNull(),
    avatarKey: text("avatar_key"),
    bannerKey: text("banner_key"),
    status: text("status", { enum: ["active", "suspended"] })
      .notNull()
      .default("active"),
    suspendedReason: text("suspended_reason"),
    slugChangedAt: timestamp("slug_changed_at", { withTimezone: true }),
    /** Saldo total de créditos (inclui reservados). Mantido junto com o extrato, na mesma transação. */
    creditBalance: integer("credit_balance").notNull().default(0),
    /** Créditos reservados por pedidos aguardando aprovação. Disponível = balance - reserved. */
    creditReserved: integer("credit_reserved").notNull().default(0),
    nextOrderNumber: integer("next_order_number").notNull().default(1),
    hiddenPlatformFontIds: uuid("hidden_platform_font_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    onboarding: jsonb("onboarding").$type<OnboardingState>(),
    /** Tutorial guiado do painel (§6.2.1); null = sem tutorial. */
    tour: jsonb("tour").$type<TourState>(),
    lowBalanceNotifiedAt: timestamp("low_balance_notified_at", {
      withTimezone: true,
    }),
    /**
     * Até quando a vendedora já viu os pedidos (§6.9): o Início avisa dos pedidos enviados depois disso.
     * Avança ao abrir a lista de pedidos ou ao dispensar o aviso (nunca só por abrir o Início).
     */
    ordersSeenAt: timestamp("orders_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /**
     * Quando a vendedora pôs o painel na tela inicial do celular (§6.1): instalou pelo aviso, disse "Já
     * adicionei" ou abriu o painel pelo ícone. null = o Início continua pedindo.
     */
    homeScreenAt: timestamp("home_screen_at", { withTimezone: true }),
    /** Modelo da mensagem do "Chamar no WhatsApp" (§6.8). null = padrão da plataforma. */
    customerContactTemplate: text("customer_contact_template"),
    /**
     * Conta encerrada pela vendedora (§7): a loja sai do ar na hora; dá para reabrir por 30 dias;
     * depois a tarefa `cron.delete-closed-stores` apaga a loja, os arquivos e a usuária.
     */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("stores_slug_key").on(t.slug),
    uniqueIndex("stores_owner_key").on(t.ownerUserId),
    index("stores_closed_idx")
      .on(t.closedAt)
      .where(sql`${t.closedAt} IS NOT NULL`),
    check("stores_credit_nonneg", sql`${t.creditBalance} >= 0`),
    check(
      "stores_reserved_range",
      sql`${t.creditReserved} >= 0 AND ${t.creditReserved} <= ${t.creditBalance}`,
    ),
    tenantPolicy("id"),
  ],
).enableRLS();

/** Slugs antigos redirecionam por 90 dias. */
export const storeSlugRedirects = pgTable(
  "store_slug_redirects",
  {
    oldSlug: text("old_slug").primaryKey(),
    storeId: storeId(() => stores.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  () => [tenantPolicy()],
).enableRLS();

/** Extrato de créditos: toda movimentação vira uma linha (auditoria). */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    kind: text("kind").$type<CreditEntryKind>().notNull(),
    /** Variação do saldo total (purchase/adjustment/consume). */
    balanceDelta: integer("balance_delta").notNull().default(0),
    /** Variação do reservado (reserve/release/consume). */
    reservedDelta: integer("reserved_delta").notNull().default(0),
    balanceAfter: integer("balance_after").notNull(),
    reservedAfter: integer("reserved_after").notNull(),
    orderId: uuid("order_id"),
    paymentId: uuid("payment_id"),
    /** Obrigatório em manual_adjustment. */
    reason: text("reason"),
    /** user id ou "system". */
    actor: text("actor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("credit_ledger_store_idx").on(t.storeId, t.createdAt),
    // Rede de segurança contra movimento duplicado: cada pedido reserva/libera/consome no máximo uma vez,
    // e cada pagamento credita no máximo uma vez.
    uniqueIndex("credit_ledger_order_kind_key")
      .on(t.orderId, t.kind)
      .where(sql`${t.orderId} IS NOT NULL`),
    uniqueIndex("credit_ledger_payment_key")
      .on(t.paymentId)
      .where(sql`${t.paymentId} IS NOT NULL`),
    // Bônus do cupom de criadora: no máximo um por loja (§5.4.2).
    uniqueIndex("credit_ledger_coupon_bonus_key")
      .on(t.storeId)
      .where(sql`${t.kind} = 'coupon_bonus'`),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * Assinatura mensal no Mercado Pago (§5.5, `/preapproval`): quem guarda o cartão e cobra todo mês é o
 * Mercado Pago. A primeira assinatura acontece antes de existir a loja (§5.4.1): `store_id` nulo até a
 * loja ser criada. No máximo uma assinatura não cancelada por pessoa.
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: id(),
    userId: text("user_id").notNull(),
    storeId: uuid("store_id").references(() => stores.id, {
      onDelete: "cascade",
    }),
    /** id do preapproval no Mercado Pago (null até a criação responder). */
    mpPreapprovalId: text("mp_preapproval_id"),
    /** Plano atual (chave de CREDIT_PACKS): créditos de cada cobrança. */
    packKey: text("pack_key").notNull(),
    /** Plano menor agendado para a próxima cobrança (o valor no Mercado Pago já foi trocado). */
    nextPackKey: text("next_pack_key"),
    /** Valor cobrado por mês no Mercado Pago agora (centavos). */
    priceCents: integer("price_cents").notNull(),
    status: text("status").$type<SubscriptionStatus>().notNull(),
    /** Fim do mês pago (próxima cobrança). null = nenhuma cobrança aprovada ainda. */
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    /** Cupom de criadora da primeira assinatura (§5.4.2): bônus no primeiro pagamento aprovado. */
    couponCode: text("coupon_code"),
    couponBonusCredits: integer("coupon_bonus_credits").notNull().default(0),
    /** Oferta de volta (§5.4.3): valor do PRIMEIRO mês com desconto. Depois da primeira cobrança aprovada,
     * vira null e o valor no Mercado Pago sobe para `priceCents`. */
    introPriceCents: integer("intro_price_cents"),
    /** Só para exibir ("Visa •••• 4242"): o cartão fica no Mercado Pago. */
    cardBrand: text("card_brand"),
    cardLast4: text("card_last4"),
    /** O valor no Mercado Pago precisa ser atualizado para `priceCents` (falhou na hora; o worker repete). */
    amountSyncPending: boolean("amount_sync_pending").notNull().default(false),
    /** Última conferência com o Mercado Pago (worker). */
    syncedAt: timestamp("synced_at", { withTimezone: true }),
    /** user = cancelou no painel; provider = cancelada/pausada no Mercado Pago; first_charge_failed. */
    cancelReason: text("cancel_reason", {
      enum: ["user", "provider", "first_charge_failed"],
    }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("subscriptions_mp_preapproval_key").on(t.mpPreapprovalId),
    uniqueIndex("subscriptions_live_user_key")
      .on(t.userId)
      .where(sql`${t.status} <> 'cancelled'`),
    index("subscriptions_store_idx").on(t.storeId, t.createdAt),
    check(
      "subscriptions_status_check",
      sql`${t.status} IN ('pending', 'authorized', 'active', 'past_due', 'cancelled')`,
    ),
    tenantPolicy(),
    // Assinatura sem loja: só a própria usuária vê (contexto `app.user_id`, ver `withUser`).
    pgPolicy("subscriptions_user_unclaimed", {
      for: "all",
      to: RUNTIME_ROLE,
      using: sql.raw(
        "store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), '')",
      ),
      withCheck: sql.raw(
        "store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), '')",
      ),
    }),
  ],
).enableRLS();

/**
 * Pagamentos via Mercado Pago: cada cobrança da assinatura (`source = subscription`, uma por fatura
 * mensal) e cada diferença paga ao subir de plano (`upgrade`). `checkout` = compras antigas de pacotes.
 * A primeira cobrança acontece antes de existir a loja (§5.4.1): `store_id` nulo + `user_id`. Ao criar a
 * loja, os pagamentos sem loja da usuária recebem o `store_id` e os aprovados são creditados (um
 * lançamento `purchase` por pagamento).
 */
export const payments = pgTable(
  "payments",
  {
    id: id(),
    /** null = compra antes da loja (ainda não usada para criar a loja). */
    storeId: uuid("store_id").references(() => stores.id, {
      onDelete: "cascade",
    }),
    /** Usuária (Better Auth) que comprou. Obrigatório quando não há loja. */
    userId: text("user_id"),
    packKey: text("pack_key").notNull(),
    credits: integer("credits").notNull(),
    amountCents: integer("amount_cents").notNull(),
    provider: text("provider").notNull().default("mercadopago"),
    providerPreferenceId: text("provider_preference_id"),
    providerPaymentId: text("provider_payment_id"),
    status: text("status", {
      enum: ["pending", "approved", "rejected", "cancelled", "refunded"],
    })
      .notNull()
      .default("pending"),
    raw: jsonb("raw"),
    /**
     * subscription = cobrança mensal da assinatura (§5.5); upgrade = diferença paga ao subir de plano;
     * checkout = compra antiga de pacote (antes do plano mensal), só leitura.
     */
    source: text("source", {
      enum: ["checkout", "subscription", "upgrade"],
    })
      .notNull()
      .default("checkout"),
    /** Antigo ("Renovar automaticamente" no checkout). Só leitura de dados velhos. */
    autoRenewOptIn: boolean("auto_renew_opt_in").notNull().default(false),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    /** Fatura da assinatura no Mercado Pago (`/authorized_payments/{id}`): uma linha por fatura. */
    providerInvoiceId: text("provider_invoice_id"),
    /** Upgrade: plano para o qual subiu (vira o plano da assinatura quando aprovado). */
    upgradeToPackKey: text("upgrade_to_pack_key"),
    /** Cupom de criadora usado nesta compra (§5.4.2), já normalizado; null = sem cupom. */
    couponCode: text("coupon_code"),
    /** Bônus do cupom (créditos extras, além de `credits`). Entra uma vez por loja. */
    couponBonusCredits: integer("coupon_bonus_credits").notNull().default(0),
    createdAt: createdAt(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("payments_provider_payment_key").on(t.providerPaymentId),
    uniqueIndex("payments_provider_invoice_key").on(t.providerInvoiceId),
    index("payments_subscription_idx").on(t.subscriptionId, t.createdAt),
    index("payments_store_idx").on(t.storeId, t.createdAt),
    index("payments_coupon_idx")
      .on(t.couponCode)
      .where(sql`${t.couponCode} IS NOT NULL`),
    index("payments_unclaimed_user_idx")
      .on(t.userId, t.createdAt)
      .where(sql`${t.storeId} IS NULL`),
    check(
      "payments_owner_check",
      sql`${t.storeId} IS NOT NULL OR ${t.userId} IS NOT NULL`,
    ),
    tenantPolicy(),
    // Compra sem loja: só a própria usuária vê (contexto `app.user_id`, ver `withUser`).
    pgPolicy("user_unclaimed", {
      for: "all",
      to: RUNTIME_ROLE,
      using: sql.raw(
        "store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), '')",
      ),
      withCheck: sql.raw(
        "store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), '')",
      ),
    }),
  ],
).enableRLS();

/** Inscrições de push (PWA) da vendedora. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    storeId: storeId(() => stores.id),
    userId: text("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_key").on(t.endpoint),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * Compras de créditos de lojas já apagadas, guardadas por obrigação fiscal (5 anos, §7).
 * Sem FK para stores (a loja não existe mais). RLS ligado sem política: só a conexão de sistema lê.
 */
export const archivedPayments = pgTable(
  "archived_payments",
  {
    /** Mesmo id do pagamento original. */
    id: uuid("id").primaryKey(),
    storeId: uuid("store_id").notNull(),
    storeName: text("store_name").notNull(),
    storeSlug: text("store_slug").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    ownerName: text("owner_name"),
    ownerEmail: text("owner_email"),
    packKey: text("pack_key").notNull(),
    credits: integer("credits").notNull(),
    amountCents: integer("amount_cents").notNull(),
    provider: text("provider").notNull(),
    providerPaymentId: text("provider_payment_id"),
    status: text("status").notNull(),
    raw: jsonb("raw"),
    paymentCreatedAt: timestamp("payment_created_at", {
      withTimezone: true,
    }).notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("archived_payments_created_idx").on(t.paymentCreatedAt)],
).enableRLS();

/**
 * Avisos recebidos do Mercado Pago (webhook): para depurar e conferir que cada um foi processado.
 * RLS ligado sem política: só a conexão de sistema lê.
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    provider: text("provider").notNull().default("mercadopago"),
    /** subscription_preapproval | subscription_authorized_payment | payment ... */
    topic: text("topic").notNull(),
    resourceId: text("resource_id").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    error: text("error"),
  },
  (t) => [index("webhook_events_resource_idx").on(t.topic, t.resourceId)],
).enableRLS();
