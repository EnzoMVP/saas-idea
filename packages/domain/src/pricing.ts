// Preço do pedido (§4.5): preço por produto e tamanho; opções não alteram preço; sem frete nem cupom.

export const MAX_ITEM_QUANTITY = 999;

export function itemTotalCents(item: {
  unitPriceCents: number;
  quantity: number;
}): number {
  return item.unitPriceCents * item.quantity;
}

export function orderTotalCents(
  items: ReadonlyArray<{ unitPriceCents: number; quantity: number }>,
): number {
  return items.reduce((sum, item) => sum + itemTotalCents(item), 0);
}

/** "R$ 1.234,50" (espaço comum entre R$ e o número). */
export function formatBrl(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, "0");
  const thousands = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}R$ ${thousands},${centavos}`;
}
