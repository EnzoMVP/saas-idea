"use client";
import { createContext, useContext } from "react";
import type { PublicStore } from "@/lib/storefront/types";

const StoreContext = createContext<PublicStore | null>(null);

export function StoreProvider({
  store,
  children,
}: {
  store: PublicStore;
  children: React.ReactNode;
}) {
  return <StoreContext value={store}>{children}</StoreContext>;
}

export function useStore(): PublicStore {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useStore fora da loja");
  return s;
}
