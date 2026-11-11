// Plano mensal (§5.5). Puras: o banco e o worker aplicam o que estas funções decidem.
//
// A vendedora assina um plano (Inicial, Popular, Escala) no cartão: os créditos do plano entram na hora e,
// todo mês, no vencimento (`periodEnd`), o plano é cobrado de novo no cartão salvo e os créditos entram outra
// vez. Créditos que sobram continuam no saldo. Os nomes no código seguem "auto renew" (a tabela da
// assinatura é `auto_renew_settings`; cada cobrança mensal é um ciclo em `auto_renew_cycles`).
//
// Ciclo de uma mensalidade:
//   (vencimento − 3 dias) ──► notified ──(vencimento, e ≥ 24 h depois do aviso entregue)──► charging ──► succeeded | failed
//                                └──(cancelou, tirou o cartão ou trocou de plano na hora)──► skipped
// Nunca há dois ciclos abertos (notified/charging) na mesma loja, e cada ciclo gera no máximo um pagamento.

import type { CreditPack } from "./index";

/** O aviso da mensalidade sai esta quantidade de horas antes do vencimento. */
export const AUTO_RENEW_NOTICE_LEAD_HOURS = 72;
/** Antecedência mínima entre o aviso ENTREGUE e a cobrança. */
export const AUTO_RENEW_NOTICE_HOURS = 24;
/** Cobrança sem resposta do provedor depois disso: o worker consulta o status. */
export const AUTO_RENEW_RECONCILE_MINUTES = 30;
/** Aviso (push/e-mail) ainda não confirmado depois disso: reenvia e o prazo recomeça. */
export const AUTO_RENEW_RENOTIFY_MINUTES = 60;

export const AUTO_RENEW_CYCLE_STATUSES = [
  "notified", // aviso enviado, cobrança agendada para charge_after
  "charging", // pagamento criado, aguardando o provedor
  "succeeded", // pagamento aprovado e créditos lançados
  "failed", // cobrança recusada: plano parado até a vendedora reativar
  "skipped", // não cobrado (plano cancelado, sem cartão ou trocado de plano antes)
] as const;
export type AutoRenewCycleStatus = (typeof AUTO_RENEW_CYCLE_STATUSES)[number];

export const OPEN_AUTO_RENEW_CYCLE_STATUSES = [
  "notified",
  "charging",
] as const satisfies readonly AutoRenewCycleStatus[];

export type AutoRenewSkipReason = "disabled" | "no_card" | "plan_changed";

export const AUTO_RENEW_SKIP_LABELS: Record<AutoRenewSkipReason, string> = {
  disabled: "Plano cancelado antes da cobrança",
  no_card: "Sem cartão cadastrado",
  plan_changed: "Plano trocado antes da cobrança (o mês recomeçou)",
};

const TRANSITIONS: Record<AutoRenewCycleStatus, AutoRenewCycleStatus[]> = {
  notified: ["charging", "skipped"],
  charging: ["succeeded", "failed"],
  succeeded: [],
  failed: [],
  skipped: [],
};

export function canTransitionAutoRenewCycle(
  from: AutoRenewCycleStatus,
  to: AutoRenewCycleStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isOpenAutoRenewCycle(status: AutoRenewCycleStatus): boolean {
  return (OPEN_AUTO_RENEW_CYCLE_STATUSES as readonly string[]).includes(status);
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Mesmo dia do mês seguinte, no mesmo horário. Mês sem esse dia → último dia do mês
 * (31/01 → 28/02 ou 29/02; 31/03 → 30/04). Calculado em UTC (o horário de Brasília não tem horário de verão).
 */
export function addOneMonth(from: Date): Date {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth();
  const day = from.getUTCDate();
  const lastDayNext = new Date(Date.UTC(y, m + 2, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      y,
      m + 1,
      Math.min(day, lastDayNext),
      from.getUTCHours(),
      from.getUTCMinutes(),
      from.getUTCSeconds(),
      from.getUTCMilliseconds(),
    ),
  );
}

/**
 * Novo vencimento depois de uma cobrança aprovada.
 * - `renewal` (mensalidade cobrada pelo worker): conta a partir do vencimento anterior, para a data não
 *   "andar" com atrasos de minutos; se mesmo assim ficaria no passado (cobrança muito atrasada), conta de agora.
 * - `start` (primeira assinatura, troca para um plano maior ou reativação cobrada na hora): um mês a partir de agora.
 */
export function periodEndAfterCharge(input: {
  kind: "renewal" | "start";
  previousPeriodEnd: Date | null;
  paidAt: Date;
}): Date {
  const { previousPeriodEnd, paidAt } = input;
  if (input.kind === "renewal" && previousPeriodEnd) {
    const next = addOneMonth(previousPeriodEnd);
    if (next.getTime() > paidAt.getTime()) return next;
  }
  return addOneMonth(paidAt);
}

export interface AutoRenewSettingsState {
  /** Plano ativo (false = cancelado pela vendedora ou parado por cobrança recusada). */
  enabled: boolean;
  /** Cartão cadastrado no provedor (perfil de pagamento). */
  hasCard: boolean;
  pack: Pick<CreditPack, "credits"> | null;
  /** Vencimento do mês atual (próxima cobrança). null = plano nunca começou. */
  periodEnd: Date | null;
}

/** Ativo, com cartão, plano válido e vencimento: vai cobrar sozinho no vencimento. */
export function isAutoRenewReady(s: AutoRenewSettingsState): boolean {
  return s.enabled && s.hasCard && s.pack !== null && s.periodEnd !== null;
}

export interface OpenCycleState {
  status: "notified" | "charging";
  /** Quando o ciclo foi aberto (ou o aviso reenviado). */
  notifiedAt: Date;
  /** Quando o push/e-mail do aviso saiu de fato (null = ainda na fila ou falhou). */
  noticeSentAt: Date | null;
  chargeAfter: Date;
}

/** Prazo mínimo da cobrança: `noticeHours` depois do aviso (entregue, ou aberto se ainda não saiu). */
export function autoRenewChargeAfter(
  noticeAt: Date,
  noticeHours = AUTO_RENEW_NOTICE_HOURS,
): Date {
  return new Date(noticeAt.getTime() + noticeHours * HOUR_MS);
}

/** Quando a cobrança pode sair: no vencimento e nunca antes de 24 h depois do aviso. */
export function autoRenewDueAt(
  periodEnd: Date,
  noticeAt: Date,
  noticeHours = AUTO_RENEW_NOTICE_HOURS,
): Date {
  return new Date(
    Math.max(
      periodEnd.getTime(),
      autoRenewChargeAfter(noticeAt, noticeHours).getTime(),
    ),
  );
}

export type AutoRenewTick =
  | { action: "none" }
  /** Abre o ciclo e avisa a vendedora; a cobrança só pode sair em `chargeAfter`. */
  | { action: "notify"; chargeAfter: Date }
  /** O aviso já foi dado há tempo suficiente, chegou o vencimento e o plano continua: cobra. */
  | { action: "charge" }
  /** O aviso não saiu (fila/e-mail falhou): reenvia e o prazo recomeça a contar. */
  | { action: "renotify"; chargeAfter: Date }
  /** Encerra o ciclo aberto sem cobrar. */
  | { action: "skip"; reason: AutoRenewSkipReason };

/**
 * O que a varredura periódica faz com uma loja. Regras (§5.5):
 * - sem ciclo aberto: abre (avisa) se o plano estiver pronto e faltarem ≤ 72 h para o vencimento;
 * - ciclo avisado: antes de cobrar confere de novo — cancelado/sem cartão → não cobra;
 * - a cobrança só sai no vencimento E `noticeHours` depois do aviso ENTREGUE (push/e-mail);
 *   aviso que não saiu em 1 h é reenviado e o prazo recomeça;
 * - ciclo cobrando: espera o provedor (o webhook ou a conciliação encerram).
 * O saldo não importa: créditos que sobram acumulam e a mensalidade é cobrada mesmo assim.
 */
export function decideAutoRenewTick(input: {
  settings: AutoRenewSettingsState;
  openCycle: OpenCycleState | null;
  now: Date;
  noticeHours?: number;
  leadHours?: number;
}): AutoRenewTick {
  const { settings, openCycle, now } = input;
  const hours = input.noticeHours ?? AUTO_RENEW_NOTICE_HOURS;
  const lead = input.leadHours ?? AUTO_RENEW_NOTICE_LEAD_HOURS;
  if (!openCycle) {
    if (!isAutoRenewReady(settings) || !settings.periodEnd)
      return { action: "none" };
    if (now.getTime() < settings.periodEnd.getTime() - lead * HOUR_MS)
      return { action: "none" };
    return {
      action: "notify",
      chargeAfter: autoRenewDueAt(settings.periodEnd, now, hours),
    };
  }
  if (openCycle.status === "charging") return { action: "none" };
  if (!settings.enabled || !settings.pack || !settings.periodEnd)
    return { action: "skip", reason: "disabled" };
  if (!settings.hasCard) return { action: "skip", reason: "no_card" };
  if (!openCycle.noticeSentAt) {
    const waited = now.getTime() - openCycle.notifiedAt.getTime();
    return waited >= AUTO_RENEW_RENOTIFY_MINUTES * 60 * 1000
      ? {
          action: "renotify",
          chargeAfter: autoRenewDueAt(settings.periodEnd, now, hours),
        }
      : { action: "none" };
  }
  const due = Math.max(
    openCycle.chargeAfter.getTime(),
    autoRenewDueAt(settings.periodEnd, openCycle.noticeSentAt, hours).getTime(),
  );
  if (now.getTime() < due) return { action: "none" };
  return { action: "charge" };
}

/** Resultado do pagamento da mensalidade → status final do ciclo (null = ainda pendente). */
export function autoRenewCycleOutcome(
  paymentStatus: "pending" | "approved" | "rejected" | "cancelled" | "refunded",
): "succeeded" | "failed" | null {
  switch (paymentStatus) {
    case "approved":
    case "refunded":
      return "succeeded";
    case "rejected":
    case "cancelled":
      return "failed";
    case "pending":
      return null;
  }
}

/**
 * Troca de plano (§5.5): para um plano mais caro é na hora (cobra o plano novo agora, os créditos dele
 * entram e o mês recomeça); para um mais barato vale a partir do próximo vencimento (nada é cobrado agora).
 */
export function planChangeKind(
  current: Pick<CreditPack, "key" | "priceCents"> | null,
  next: Pick<CreditPack, "key" | "priceCents">,
): "same" | "upgrade" | "downgrade" {
  if (!current) return "upgrade";
  if (current.key === next.key) return "same";
  return next.priceCents > current.priceCents ? "upgrade" : "downgrade";
}

/**
 * Situação do plano para as telas:
 * - `active`: ativo, com cartão; cobra no vencimento;
 * - `needs_card`: ativo sem cartão (removeu o cartão): não cobra até cadastrar outro;
 * - `cancelled`: cancelado pela vendedora (os créditos que sobraram continuam; pode reativar);
 * - `failed`: parado porque a cobrança foi recusada (troca o cartão e reativa);
 * - `none`: nunca assinou (lojas antigas/de teste).
 */
export type SubscriptionState =
  | "active"
  | "needs_card"
  | "cancelled"
  | "failed"
  | "none";

export function subscriptionState(
  s: {
    enabled: boolean;
    hasCard: boolean;
    periodEnd: Date | null;
    disabledReason: "charge_failed" | null;
  } | null,
): SubscriptionState {
  if (!s || !s.periodEnd) return "none";
  if (!s.enabled)
    return s.disabledReason === "charge_failed" ? "failed" : "cancelled";
  return s.hasCard ? "active" : "needs_card";
}

/**
 * Reativar o plano: dentro do mês já pago só religa (nada é cobrado agora, a cobrança fica para o
 * vencimento); com o mês vencido, cobra o plano na hora e o mês recomeça.
 */
export function reactivationNeedsCharge(
  periodEnd: Date | null,
  now: Date,
): boolean {
  return !periodEnd || periodEnd.getTime() <= now.getTime();
}
