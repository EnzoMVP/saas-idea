// Prazos do pedido pendente (§5.2: 7 dias sem aprovação → expirado; aviso 1 dia antes, §6.9).

import { PENDING_EXPIRY_DAYS } from "./index";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Aviso "pedido perto de expirar" com esta antecedência. */
export const EXPIRY_WARNING_HOURS = 24;
/** Imagens de rascunho (não enviadas) são apagadas depois disto. */
export const DRAFT_UPLOAD_TTL_DAYS = 7;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Prazo de um pedido pendente que entrou (ou voltou) na fila agora. */
export function pendingExpiresAt(now: Date): Date {
  return addDays(now, PENDING_EXPIRY_DAYS);
}

export function isExpired(expiresAt: Date | null, now: Date): boolean {
  return expiresAt !== null && expiresAt.getTime() <= now.getTime();
}

/** Ainda não expirou, mas expira nas próximas EXPIRY_WARNING_HOURS. */
export function isExpiringSoon(expiresAt: Date | null, now: Date): boolean {
  if (expiresAt === null) return false;
  const left = expiresAt.getTime() - now.getTime();
  return left > 0 && left <= EXPIRY_WARNING_HOURS * 60 * 60 * 1000;
}

/** "agora", "há 5 min", "há 3 h", "há 2 dias" (lista de pedidos). */
export function formatAge(from: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - from.getTime()) / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}
