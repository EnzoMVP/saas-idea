"use client";
import type { CoverDesign } from "@capaki/print-engine";
// Carrinho e rascunhos no navegador (localStorage, um carrinho por loja). Sem login, sem servidor.
import { useCallback, useSyncExternalStore } from "react";
import type { ImageRef } from "@/components/editor/contract";
import type { SubmitOrderResult } from "@/lib/orders/contract";
import { emptyCart, parseCart } from "./cart";
import type { CartState, CustomerFileView } from "./types";

const cartKey = (storeId: string) => `capaki:cart:v1:${storeId}`;
const CHANGE_EVENT = "capaki:cart-change";

function safeGet(storage: "local" | "session", key: string): string | null {
  try {
    return (storage === "local" ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

function safeSet(
  storage: "local" | "session",
  key: string,
  value: string | null,
) {
  try {
    const s = storage === "local" ? localStorage : sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    // modo privado/cota cheia: segue só em memória nesta página
  }
}

const snapshots = new Map<string, { raw: string | null; state: CartState }>();

export function readCart(storeId: string): CartState {
  const raw = safeGet("local", cartKey(storeId));
  const cached = snapshots.get(storeId);
  if (cached && cached.raw === raw) return cached.state;
  const state = parseCart(raw);
  snapshots.set(storeId, { raw, state });
  return state;
}

export function writeCart(storeId: string, state: CartState) {
  safeSet(
    "local",
    cartKey(storeId),
    state.entries.length ? JSON.stringify(state) : null,
  );
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CHANGE_EVENT, cb);
  };
}

/** `cart` é null durante a renderização no servidor/hidratação (ainda não lido do navegador). */
export function useCart(storeId: string): {
  cart: CartState | null;
  update: (fn: (s: CartState) => CartState) => void;
} {
  const cart = useSyncExternalStore(
    subscribe,
    () => readCart(storeId),
    () => null,
  );
  const update = useCallback(
    (fn: (s: CartState) => CartState) =>
      writeCart(storeId, fn(readCart(storeId))),
    [storeId],
  );
  return { cart, update };
}

export function clearCart(storeId: string) {
  writeCart(storeId, emptyCart());
}

// ── Rascunho da personalização (autosave) ───────────────────────────────────

export const DRAFT_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export interface Draft {
  v: 1;
  savedAt: number;
  sizeId: string;
  optionIds: Record<string, string>;
  design: CoverDesign;
  quantity: number;
  /** Imagens enviadas pela cliente (as artes da loja vêm sempre do servidor). */
  images: Record<string, ImageRef>;
  /** Miolo/envelope enviados pela cliente. */
  files?: Record<string, CustomerFileView>;
}

export const draftKey = (
  storeId: string,
  productId: string,
  designId: string | null,
) => `capaki:draft:v1:${storeId}:${productId}:${designId ?? "diy"}`;

export function loadDraft(key: string): Draft | null {
  const raw = safeGet("local", key);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Draft;
    if (d.v !== 1 || Date.now() - d.savedAt > DRAFT_MAX_AGE_MS) return null;
    if (typeof d.sizeId !== "string" || typeof d.design !== "object")
      return null;
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(key: string, d: Omit<Draft, "v" | "savedAt">) {
  safeSet("local", key, JSON.stringify({ ...d, v: 1, savedAt: Date.now() }));
}

export function clearDraft(key: string) {
  safeSet("local", key, null);
}

// ── Último pedido enviado (tela de sucesso sobrevive a recarregar a página) ─────

export type SentOrder = Extract<SubmitOrderResult, { ok: true }>;

const lastOrderKey = (storeId: string) => `capaki:last-order:${storeId}`;

export function saveLastOrder(storeId: string, o: SentOrder) {
  safeSet("session", lastOrderKey(storeId), JSON.stringify(o));
}

export function loadLastOrder(storeId: string): SentOrder | null {
  const raw = safeGet("session", lastOrderKey(storeId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SentOrder;
  } catch {
    return null;
  }
}

export function clearLastOrder(storeId: string) {
  safeSet("session", lastOrderKey(storeId), null);
}

// ── "Continuar aqui" no navegador interno (vale para a sessão) ───────────────

const STAY_KEY = "capaki:inapp-stay";
export const inAppStayChosen = () => safeGet("session", STAY_KEY) === "1";
export const rememberInAppStay = () => safeSet("session", STAY_KEY, "1");
