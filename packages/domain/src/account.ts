// Encerramento de conta e dados da cliente (§7, LGPD).
// Conta encerrada: a loja sai do ar na hora; a vendedora pode reabrir por 30 dias; depois tudo é apagado.

import { addDays } from "./expiry";

/** Dias entre o encerramento e a exclusão definitiva (a vendedora pode reabrir nesse período). */
export const ACCOUNT_DELETION_GRACE_DAYS = 30;

/** Registros de compra de créditos guardados após a exclusão da loja (obrigação fiscal). */
export const PAYMENT_RECORD_RETENTION_YEARS = 5;

/** Palavra que a vendedora digita para confirmar o encerramento. */
export const CLOSE_ACCOUNT_CONFIRMATION_WORD = "ENCERRAR";

/** Nota gravada na linha do tempo do pedido quando os dados da cliente são apagados. */
export const CUSTOMER_DATA_ERASED_NOTE = "Nome e WhatsApp da cliente apagados";

export interface StoreAvailability {
  status: "active" | "suspended";
  closedAt: Date | null;
}

/** A loja pública está no ar? (nem suspensa pelo admin, nem encerrada pela vendedora) */
export function isStoreOnline(store: StoreAvailability): boolean {
  return store.status === "active" && store.closedAt === null;
}

/** Data em que a conta encerrada é apagada de vez. */
export function accountDeletionDueAt(closedAt: Date): Date {
  return addDays(closedAt, ACCOUNT_DELETION_GRACE_DAYS);
}

/** A conta encerrada já passou do prazo e deve ser apagada. */
export function isAccountDeletionDue(
  closedAt: Date | null,
  now: Date,
): boolean {
  return (
    closedAt !== null &&
    accountDeletionDueAt(closedAt).getTime() <= now.getTime()
  );
}

/** Encerrada e ainda dentro dos 30 dias: dá para reabrir. */
export function canReopenAccount(closedAt: Date | null, now: Date): boolean {
  return closedAt !== null && !isAccountDeletionDue(closedAt, now);
}

/** Limite de `closed_at` para a varredura: lojas encerradas até este instante já venceram. */
export function accountDeletionCutoff(now: Date): Date {
  return addDays(now, -ACCOUNT_DELETION_GRACE_DAYS);
}

/** Dias inteiros que faltam para a exclusão (arredonda para cima; 0 se já venceu). */
export function daysUntilAccountDeletion(closedAt: Date, now: Date): number {
  const ms = accountDeletionDueAt(closedAt).getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / (24 * 60 * 60 * 1000));
}

/** Confirmação digitada (sem diferenciar maiúsculas e espaços nas pontas). */
export function isCloseAccountConfirmed(typed: string): boolean {
  return typed.trim().toUpperCase() === CLOSE_ACCOUNT_CONFIRMATION_WORD;
}

/** Registros de pagamento guardados depois disto podem ser apagados. */
export function paymentRecordPurgeCutoff(now: Date): Date {
  const d = new Date(now.getTime());
  d.setUTCFullYear(d.getUTCFullYear() - PAYMENT_RECORD_RETENTION_YEARS);
  return d;
}
