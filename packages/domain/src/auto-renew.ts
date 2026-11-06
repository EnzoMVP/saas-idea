// Renovação automática de créditos (§5.5). Puras: o banco e o worker aplicam o que estas funções decidem.
//
// Ciclo de uma renovação:
//   (saldo ≤ limiar) ──► notified ──(24 h, ainda ligada e saldo ainda baixo)──► charging ──► succeeded | failed
//                           └──(desligou, tirou o cartão ou o saldo subiu)──► skipped
// Nunca há dois ciclos abertos (notified/charging) na mesma loja, e cada ciclo gera no máximo um pagamento.

import type { CreditPack } from "./index";

/** Antecedência mínima entre o aviso e a cobrança. */
export const AUTO_RENEW_NOTICE_HOURS = 24;
/** "Perto do fim": disponível ≤ 10% do pacote da renovação… */
export const AUTO_RENEW_THRESHOLD_RATIO = 0.1;
/** …e nunca menos que 5 créditos (o mesmo do aviso de saldo baixo). */
export const AUTO_RENEW_MIN_THRESHOLD = 5;
/** Cobrança sem resposta do provedor depois disso: o worker consulta o status. */
export const AUTO_RENEW_RECONCILE_MINUTES = 30;
/** Aviso (push/e-mail) ainda não confirmado depois disso: reenvia e o prazo recomeça. */
export const AUTO_RENEW_RENOTIFY_MINUTES = 60;

export const AUTO_RENEW_CYCLE_STATUSES = [
  "notified", // aviso enviado, cobrança agendada para charge_after
  "charging", // pagamento criado, aguardando o provedor
  "succeeded", // pagamento aprovado e créditos lançados
  "failed", // cobrança recusada: renovação desligada até a vendedora religar
  "skipped", // não cobrado (renovação desligada, sem cartão ou saldo recuperado)
] as const;
export type AutoRenewCycleStatus = (typeof AUTO_RENEW_CYCLE_STATUSES)[number];

export const OPEN_AUTO_RENEW_CYCLE_STATUSES = [
  "notified",
  "charging",
] as const satisfies readonly AutoRenewCycleStatus[];

export type AutoRenewSkipReason = "disabled" | "no_card" | "balance_recovered";

export const AUTO_RENEW_SKIP_LABELS: Record<AutoRenewSkipReason, string> = {
  disabled: "Renovação automática desativada antes da cobrança",
  no_card: "Sem cartão cadastrado",
  balance_recovered: "Os créditos voltaram a subir antes da cobrança",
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

/** Limiar de "créditos perto do fim" para o pacote escolhido para a renovação. */
export function autoRenewThreshold(pack: Pick<CreditPack, "credits">): number {
  return Math.max(
    AUTO_RENEW_MIN_THRESHOLD,
    Math.ceil(pack.credits * AUTO_RENEW_THRESHOLD_RATIO),
  );
}

export interface AutoRenewSettingsState {
  enabled: boolean;
  /** Cartão cadastrado no provedor (perfil de pagamento). */
  hasCard: boolean;
  pack: Pick<CreditPack, "credits"> | null;
}

/** Ligada, com cartão e pacote válido: pode abrir um ciclo. */
export function isAutoRenewReady(s: AutoRenewSettingsState): boolean {
  return s.enabled && s.hasCard && s.pack !== null;
}

export interface OpenCycleState {
  status: "notified" | "charging";
  /** Quando o ciclo foi aberto (ou o aviso reenviado). */
  notifiedAt: Date;
  /** Quando o push/e-mail do aviso saiu de fato (null = ainda na fila ou falhou). */
  noticeSentAt: Date | null;
  chargeAfter: Date;
}

const HOUR_MS = 60 * 60 * 1000;

/** Prazo da cobrança: `noticeHours` depois do aviso entregue (ou do aviso no painel, se ainda não saiu). */
export function autoRenewChargeAfter(
  noticeAt: Date,
  noticeHours = AUTO_RENEW_NOTICE_HOURS,
): Date {
  return new Date(noticeAt.getTime() + noticeHours * HOUR_MS);
}

export type AutoRenewTick =
  | { action: "none" }
  /** Abre o ciclo e avisa a vendedora; a cobrança só pode sair em `chargeAfter`. */
  | { action: "notify"; chargeAfter: Date }
  /** O aviso já foi dado há tempo suficiente e as condições continuam: cobra. */
  | { action: "charge" }
  /** O aviso não saiu (fila/e-mail falhou): reenvia e o prazo recomeça a contar. */
  | { action: "renotify"; chargeAfter: Date }
  /** Encerra o ciclo aberto sem cobrar. */
  | { action: "skip"; reason: AutoRenewSkipReason };

/**
 * O que a varredura periódica faz com uma loja. `available` = saldo − reservado no momento
 * (com a loja travada). Regras (§5.5):
 * - sem ciclo aberto: abre (avisa) se estiver pronta e o disponível ≤ limiar;
 * - ciclo avisado: antes de cobrar confere de novo — desligada/sem cartão/saldo recuperado → não cobra;
 * - a cobrança só sai `noticeHours` depois do aviso ENTREGUE (push/e-mail) e nunca antes de `chargeAfter`;
 *   aviso que não saiu em 1 h é reenviado e o prazo recomeça;
 * - ciclo cobrando: espera o provedor (o webhook ou a conciliação encerram).
 */
export function decideAutoRenewTick(input: {
  settings: AutoRenewSettingsState;
  available: number;
  openCycle: OpenCycleState | null;
  now: Date;
  noticeHours?: number;
}): AutoRenewTick {
  const { settings, available, openCycle, now } = input;
  const hours = input.noticeHours ?? AUTO_RENEW_NOTICE_HOURS;
  if (!openCycle) {
    if (!isAutoRenewReady(settings) || !settings.pack)
      return { action: "none" };
    if (available > autoRenewThreshold(settings.pack))
      return { action: "none" };
    return { action: "notify", chargeAfter: autoRenewChargeAfter(now, hours) };
  }
  if (openCycle.status === "charging") return { action: "none" };
  if (!settings.enabled || !settings.pack)
    return { action: "skip", reason: "disabled" };
  if (!settings.hasCard) return { action: "skip", reason: "no_card" };
  if (available > autoRenewThreshold(settings.pack))
    return { action: "skip", reason: "balance_recovered" };
  if (!openCycle.noticeSentAt) {
    const waited = now.getTime() - openCycle.notifiedAt.getTime();
    return waited >= AUTO_RENEW_RENOTIFY_MINUTES * 60 * 1000
      ? { action: "renotify", chargeAfter: autoRenewChargeAfter(now, hours) }
      : { action: "none" };
  }
  const due = Math.max(
    openCycle.chargeAfter.getTime(),
    autoRenewChargeAfter(openCycle.noticeSentAt, hours).getTime(),
  );
  if (now.getTime() < due) return { action: "none" };
  return { action: "charge" };
}

/** Resultado do pagamento da renovação → status final do ciclo (null = ainda pendente). */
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
 * A opção "Renovar automaticamente" aparece no checkout só na primeira compra (nenhum pagamento
 * aprovado ainda). Depois ela vive no painel de créditos.
 */
export function showAutoRenewOptInAtCheckout(
  approvedPurchases: number,
): boolean {
  return approvedPurchases === 0;
}

/** Valor padrão da opção no checkout: já vem marcada. */
export const AUTO_RENEW_OPT_IN_DEFAULT = true;
