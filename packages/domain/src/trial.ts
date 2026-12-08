// Mês grátis por convite (spec §5.4.4): o dono gera um convite individual, de uso único, para uma vendedora.
// Ela cria a loja sem pagar; o mês grátis (com os créditos do plano Popular) só começa quando a loja fica
// pronta (tem produto e ela concluiu o tutorial guiado ou chegou à etapa "Loja no ar"). Convite que não vira loja pronta em 7 dias vence.

const DAY = 24 * 60 * 60 * 1000;

/** Prazo para a loja ficar pronta, contado da criação do convite. */
export const TRIAL_INVITE_DAYS = 7;
/** Duração do mês grátis, contado de quando a loja ficou pronta. */
export const TRIAL_DAYS = 30;
/** Créditos do mês grátis (os do plano Popular). */
export const TRIAL_CREDITS = 80;
/** Lembretes antes do fim: 7 dias antes e no último dia. */
export const TRIAL_REMINDERS = [
  { step: 1, beforeEndMs: 7 * DAY },
  { step: 2, beforeEndMs: 1 * DAY },
] as const;

export interface TrialInviteFacts {
  expiresAt: Date;
  claimedAt: Date | null;
  startedAt: Date | null;
  endsAt: Date | null;
  revokedAt: Date | null;
}

export type TrialInviteStatus =
  /** Ninguém usou o link ainda. */
  | "sent"
  /** Ela entrou pelo link (criou a conta e talvez a loja) e ainda está montando. */
  | "setting_up"
  /** Passou o prazo sem a loja ficar pronta. */
  | "expired"
  /** Cancelado pelo dono antes de começar. */
  | "revoked"
  /** No mês grátis. */
  | "trial"
  /** Assinou um plano (durante ou depois do mês grátis). */
  | "subscribed"
  /** O mês grátis acabou e ela não assinou. */
  | "ended";

export const TRIAL_INVITE_STATUS_LABELS: Record<TrialInviteStatus, string> = {
  sent: "Enviado",
  setting_up: "Montando a loja",
  expired: "Venceu",
  revoked: "Cancelado",
  trial: "No mês grátis",
  subscribed: "Assinou",
  ended: "Acabou sem assinar",
};

export function trialInviteStatus(
  invite: TrialInviteFacts,
  now: Date,
  subscribed: boolean,
): TrialInviteStatus {
  if (invite.startedAt) {
    if (subscribed) return "subscribed";
    return invite.endsAt && now.getTime() < invite.endsAt.getTime()
      ? "trial"
      : "ended";
  }
  if (subscribed && invite.claimedAt) return "subscribed";
  if (invite.revokedAt) return "revoked";
  if (now.getTime() >= invite.expiresAt.getTime()) return "expired";
  return invite.claimedAt ? "setting_up" : "sent";
}

/** O link ainda pode ser usado por quem nunca o usou (nem cancelado, nem vencido, nem começado). */
export function isTrialInviteOpen(
  invite: Pick<TrialInviteFacts, "expiresAt" | "startedAt" | "revokedAt">,
  now: Date,
): boolean {
  return (
    !invite.revokedAt &&
    !invite.startedAt &&
    now.getTime() < invite.expiresAt.getTime()
  );
}

/**
 * Loja pronta para o mês grátis começar: tem produto e ela chegou ao fim do caminho de montar a loja (a etapa "Loja no
 * ar" do primeiro uso ou o fim do tutorial guiado, que é o caminho obrigatório das lojas novas).
 */
export function isStoreReadyForTrial(facts: {
  hasProduct: boolean;
  publishedDone: boolean;
  tourCompleted: boolean;
}): boolean {
  return facts.hasProduct && (facts.publishedDone || facts.tourCompleted);
}

export function trialInviteExpiry(createdAt: Date): Date {
  return new Date(createdAt.getTime() + TRIAL_INVITE_DAYS * DAY);
}

export function trialEnd(startedAt: Date): Date {
  return new Date(startedAt.getTime() + TRIAL_DAYS * DAY);
}

/** Dias que faltam (arredondado para cima; 0 quando acabou). */
export function trialDaysLeft(endsAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY));
}

/**
 * Lembrete a enviar agora (1 = uma semana antes, 2 = último dia), ou null. Se mais de um venceu (worker
 * parado), manda só o mais recente. Depois do fim, nenhum.
 */
export function dueTrialReminder(
  endsAt: Date,
  remindedStep: number,
  now: Date,
): number | null {
  const t = now.getTime();
  if (t >= endsAt.getTime()) return null;
  let due: number | null = null;
  for (const r of TRIAL_REMINDERS)
    if (t >= endsAt.getTime() - r.beforeEndMs && r.step > remindedStep)
      due = r.step;
  return due;
}

/**
 * Créditos que saem no fim do mês grátis sem assinatura: o que sobrou dos créditos do convite, sem mexer nos
 * reservados por pedidos já enviados (esses seguem o caminho normal).
 */
export function trialCreditsToRemove(
  available: number,
  trialCredits: number,
): number {
  return Math.max(0, Math.min(available, trialCredits));
}
