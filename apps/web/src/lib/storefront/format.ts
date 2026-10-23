// Formatação de valores exibidos na loja (e reaproveitada pelo painel e pelas mensagens de WhatsApp).

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** 12345 → "R$ 123,45" (espaço normal, não o NBSP do Intl, para caber em mensagens de texto). */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100).replace(/\s/g, " ");
}

/** "1 item" / "3 itens". */
export function pluralize(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

/** "23 de out., 14:05" no fuso de Brasília. */
export function formatDateTime(date: Date | string): string {
  return dateTime.format(typeof date === "string" ? new Date(date) : date);
}
