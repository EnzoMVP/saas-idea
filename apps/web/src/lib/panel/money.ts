// Dinheiro em centavos inteiros; entrada e exibição em reais no formato brasileiro.

/** "60" → 6000; "59,90" → 5990; "1.234,5" → 123450; "R$ 12,00" → 1200. null se inválido. */
export function parseBrlToCents(input: string): number | null {
  const cleaned = input.replace(/R\$|\s/g, "").trim();
  if (!cleaned) return null;
  if (
    !/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$|^\d+\.\d{1,2}$/.test(
      cleaned,
    )
  )
    return null;
  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replaceAll(".", "").replace(",", ".");
  } else if (/^\d+\.\d{1,2}$/.test(cleaned)) {
    // "59.90" digitado com ponto decimal
    normalized = cleaned;
  } else {
    normalized = cleaned.replaceAll(".", "");
  }
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** 5990 → "R$ 59,90". */
export function formatBrl(cents: number): string {
  return brl.format(cents / 100).replace(/ /g, " ");
}

/** 5990 → "59,90" (valor para pré-preencher o campo). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}
