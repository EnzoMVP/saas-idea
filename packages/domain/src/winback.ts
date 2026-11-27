// Reconquista de quem deixou e-mail e WhatsApp e não assinou (spec §5.4.3).
// Poucos e-mails, espaçados: 1 hora, 1 dia, 1 semana (com a oferta) e 2 semanas (a oferta de novo). Depois, nada.
// A oferta é um desconto no PRIMEIRO mês (não é cupom: não se confunde com o cupom de criadora, que dá créditos).

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Desconto do primeiro mês da oferta de volta (%). */
export const WINBACK_DISCOUNT_PERCENT = 15;

/** Quanto tempo a oferta vale depois de cada e-mail que a traz. */
export const WINBACK_OFFER_DAYS = 7;

/** Contatos mais antigos que isto não entram na sequência (evita disparar para a base antiga de uma vez). */
export const WINBACK_MAX_AGE_DAYS = 21;

export interface WinbackStep {
  /** 1 a 4, na ordem de envio. */
  step: number;
  /** Tempo depois de deixar o contato. */
  afterMs: number;
  /** Este e-mail traz (e renova) a oferta. */
  offer: boolean;
}

export const WINBACK_STEPS: readonly WinbackStep[] = [
  { step: 1, afterMs: HOUR, offer: false },
  { step: 2, afterMs: DAY, offer: false },
  { step: 3, afterMs: 7 * DAY, offer: true },
  { step: 4, afterMs: 14 * DAY, offer: true },
];

export const WINBACK_LAST_STEP = WINBACK_STEPS.length;

/**
 * Próximo e-mail a enviar agora, ou null. Se o worker ficou parado e mais de um venceu, manda só o
 * mais recente (nunca dois de uma vez).
 */
export function dueWinbackStep(
  contactAt: Date,
  sentStep: number,
  now: Date,
): WinbackStep | null {
  const elapsed = now.getTime() - contactAt.getTime();
  if (elapsed > WINBACK_MAX_AGE_DAYS * DAY) return null;
  let due: WinbackStep | null = null;
  for (const s of WINBACK_STEPS)
    if (s.step > sentStep && elapsed >= s.afterMs) due = s;
  return due;
}

/** Até quando vale a oferta enviada agora. */
export function winbackOfferExpiry(sentAt: Date): Date {
  return new Date(sentAt.getTime() + WINBACK_OFFER_DAYS * DAY);
}

export function isWinbackOfferActive(
  expiresAt: Date | null | undefined,
  now: Date,
): boolean {
  return !!expiresAt && expiresAt.getTime() > now.getTime();
}

/** Preço do primeiro mês com o desconto (centavos, arredondado). */
export function winbackIntroPriceCents(priceCents: number): number {
  return Math.round((priceCents * (100 - WINBACK_DISCOUNT_PERCENT)) / 100);
}
