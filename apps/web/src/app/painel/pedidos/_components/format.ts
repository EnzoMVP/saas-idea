import type { OrderStatus } from "@capaki/domain";

const TZ = "America/Sao_Paulo";

export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** "em 3 dias", "em 5 h", "hoje". */
export function formatUntil(d: Date, now: Date): string {
  const hours = Math.floor((d.getTime() - now.getTime()) / 3_600_000);
  if (hours <= 0) return "a qualquer momento";
  if (hours < 24) return `em ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "em 1 dia" : `em ${days} dias`;
}

/** Cores calmas por status (fundo suave + texto). */
export const STATUS_TONE: Record<OrderStatus, string> = {
  awaiting_approval:
    "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  awaiting_credits:
    "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  approved:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  in_production:
    "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  delivered: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
  rejected: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  cancelled: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  expired: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
};

export function actorLabel(actor: string): string {
  if (actor === "customer") return "cliente";
  if (actor === "system") return "automático";
  return "você";
}
