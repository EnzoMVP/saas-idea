const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const monthYear = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

export function formatBRL(cents: number): string {
  return brl.format(cents / 100).replace(/ /g, " ");
}

export function formatDateTime(date: Date | null | undefined): string {
  return date ? dateTime.format(date).replace(",", "") : "—";
}

/** "Outubro de 2026" (só a primeira letra maiúscula). */
export function formatMonth(date: Date): string {
  const s = monthYear.format(date);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatInt(n: number): string {
  return n.toLocaleString("pt-BR");
}

/** "+5" / "−3" / "0" para movimentos de crédito. */
export function formatDelta(n: number): string {
  if (n > 0) return `+${formatInt(n)}`;
  if (n < 0) return `−${formatInt(-n)}`;
  return "0";
}
