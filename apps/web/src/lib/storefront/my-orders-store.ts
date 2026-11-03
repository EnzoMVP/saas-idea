"use client";
// "Meus pedidos" no navegador (localStorage, uma lista por loja). Ver my-orders.ts.
import { useCallback, useSyncExternalStore } from "react";
import {
  parseSavedOrders,
  removeSavedOrder,
  type SavedOrder,
  type SavedOrdersState,
  upsertSavedOrder,
} from "./my-orders";

const key = (storeId: string) => `capaki:my-orders:v1:${storeId}`;
const CHANGE_EVENT = "capaki:my-orders-change";

function readRaw(storeId: string): string | null {
  try {
    return localStorage.getItem(key(storeId));
  } catch {
    return null;
  }
}

function writeRaw(storeId: string, state: SavedOrdersState) {
  try {
    if (state.orders.length)
      localStorage.setItem(key(storeId), JSON.stringify(state));
    else localStorage.removeItem(key(storeId));
  } catch {
    // modo privado/cota cheia/bloqueado: a lista só não fica guardada neste aparelho
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const snapshots = new Map<
  string,
  { raw: string | null; state: SavedOrdersState }
>();

export function readSavedOrders(storeId: string): SavedOrdersState {
  const raw = readRaw(storeId);
  const cached = snapshots.get(storeId);
  if (cached && cached.raw === raw) return cached.state;
  const state = parseSavedOrders(raw);
  snapshots.set(storeId, { raw, state });
  return state;
}

/** Guarda (ou atualiza) um pedido na lista deste aparelho. Nunca lança. */
export function rememberOrder(
  storeId: string,
  order: Omit<SavedOrder, "savedAt">,
) {
  try {
    writeRaw(
      storeId,
      upsertSavedOrder(readSavedOrders(storeId), order, Date.now()),
    );
  } catch {
    // ignorado: é só uma conveniência
  }
}

export function forgetOrder(storeId: string, token: string) {
  writeRaw(storeId, removeSavedOrder(readSavedOrders(storeId), token));
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CHANGE_EVENT, cb);
  };
}

/** `orders` é null no servidor/hidratação (ainda não lido do navegador). */
export function useSavedOrders(storeId: string): {
  orders: SavedOrder[] | null;
  forget: (token: string) => void;
} {
  const state = useSyncExternalStore(
    subscribe,
    () => readSavedOrders(storeId),
    () => null,
  );
  const forget = useCallback(
    (token: string) => forgetOrder(storeId, token),
    [storeId],
  );
  return { orders: state?.orders ?? null, forget };
}
