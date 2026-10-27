// Regras puras do carrinho (sem I/O). Persistência em `cart-store.ts`.
import type { CartItem } from "../orders/contract";
import type { CartEntry, CartState } from "./types";

export const MAX_QUANTITY = 999;
export const MAX_CART_ENTRIES = 30;

export const emptyCart = (): CartState => ({ version: 1, entries: [] });

export function clampQuantity(q: number): number {
  if (!Number.isFinite(q)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.round(q)));
}

/** JSON estável (chaves ordenadas) para comparar configurações. */
function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

/** Mesma configuração (produto, tamanho, modelo, opções e capa) — só a quantidade pode diferir. */
export function sameConfiguration(a: CartItem, b: CartItem): boolean {
  return (
    a.productId === b.productId &&
    a.productSizeId === b.productSizeId &&
    a.mode === b.mode &&
    (a.designId ?? null) === (b.designId ?? null) &&
    stableStringify(a.optionIds) === stableStringify(b.optionIds) &&
    stableStringify(a.design) === stableStringify(b.design)
  );
}

/**
 * Adiciona um item. Configuração idêntica a um item existente soma a quantidade
 * (30 agendas iguais são um item só, não 30).
 */
export function addEntry(state: CartState, entry: CartEntry): CartState {
  const same = state.entries.find((e) => sameConfiguration(e.item, entry.item));
  if (same) {
    return {
      ...state,
      entries: state.entries.map((e) =>
        e === same
          ? {
              ...e,
              item: {
                ...e.item,
                quantity: clampQuantity(e.item.quantity + entry.item.quantity),
              },
            }
          : e,
      ),
    };
  }
  const item = { ...entry.item, quantity: clampQuantity(entry.item.quantity) };
  return {
    ...state,
    entries: [...state.entries, { ...entry, item }].slice(-MAX_CART_ENTRIES),
  };
}

/** Substitui um item (edição). Se a nova configuração ficar igual a outro item, os dois se juntam. */
export function replaceEntry(
  state: CartState,
  localId: string,
  entry: CartEntry,
): CartState {
  const idx = state.entries.findIndex((e) => e.item.localId === localId);
  if (idx < 0) return addEntry(state, entry);
  const without = {
    ...state,
    entries: state.entries.filter((e) => e.item.localId !== localId),
  };
  const twin = without.entries.find((e) =>
    sameConfiguration(e.item, entry.item),
  );
  if (twin) return addEntry(without, entry);
  const entries = [...without.entries];
  entries.splice(idx, 0, {
    ...entry,
    item: {
      ...entry.item,
      localId,
      quantity: clampQuantity(entry.item.quantity),
    },
  });
  return { ...state, entries };
}

export function removeEntry(state: CartState, localId: string): CartState {
  return {
    ...state,
    entries: state.entries.filter((e) => e.item.localId !== localId),
  };
}

export function setQuantity(
  state: CartState,
  localId: string,
  quantity: number,
): CartState {
  return {
    ...state,
    entries: state.entries.map((e) =>
      e.item.localId === localId
        ? { ...e, item: { ...e.item, quantity: clampQuantity(quantity) } }
        : e,
    ),
  };
}

export function lineTotalCents(entry: CartEntry): number {
  return entry.display.unitPriceCents * entry.item.quantity;
}

export interface CartTotals {
  /** Itens distintos (configurações). */
  items: number;
  /** Unidades somando as quantidades. */
  units: number;
  totalCents: number;
}

export function cartTotals(entries: readonly CartEntry[]): CartTotals {
  let units = 0;
  let totalCents = 0;
  for (const e of entries) {
    if (e.display.unavailable) continue;
    units += e.item.quantity;
    totalCents += lineTotalCents(e);
  }
  return {
    items: entries.filter((e) => !e.display.unavailable).length,
    units,
    totalCents,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isEntry(v: unknown): v is CartEntry {
  if (!isRecord(v) || !isRecord(v.item) || !isRecord(v.display)) return false;
  const it = v.item;
  const d = v.display;
  return (
    typeof it.localId === "string" &&
    typeof it.productId === "string" &&
    typeof it.productSizeId === "string" &&
    (it.mode === "ready_design" || it.mode === "diy") &&
    isRecord(it.design) &&
    isRecord(it.optionIds) &&
    typeof it.quantity === "number" &&
    typeof d.productName === "string" &&
    typeof d.sizeLabel === "string" &&
    typeof d.unitPriceCents === "number" &&
    isRecord(d.spec) &&
    isRecord(d.images) &&
    Array.isArray(d.options)
  );
}

/** Lê o carrinho salvo; descarta silenciosamente o que estiver corrompido ou numa versão antiga. */
export function parseCart(raw: string | null): CartState {
  if (!raw) return emptyCart();
  try {
    const v: unknown = JSON.parse(raw);
    if (!isRecord(v) || v.version !== 1 || !Array.isArray(v.entries))
      return emptyCart();
    return { version: 1, entries: v.entries.filter(isEntry) };
  } catch {
    return emptyCart();
  }
}

/** Itens a enviar no pedido (só os disponíveis). */
export function toSubmitItems(entries: readonly CartEntry[]): CartItem[] {
  return entries.filter((e) => !e.display.unavailable).map((e) => e.item);
}

export function newLocalId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
