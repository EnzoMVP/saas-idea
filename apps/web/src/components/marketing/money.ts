const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** R$ 1.234,56 */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100).replace(/ /g, " ");
}

/** R$ 99 quando inteiro, R$ 0,99 quando tem centavos. */
export function formatBRLShort(cents: number): string {
  if (cents % 100 === 0) {
    return `R$ ${(cents / 100).toLocaleString("pt-BR")}`;
  }
  return formatBRL(cents);
}

export function formatNumber(value: number, maxFractionDigits = 1): string {
  return value.toLocaleString("pt-BR", {
    maximumFractionDigits: maxFractionDigits,
  });
}
