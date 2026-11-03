"use client";
// Abrir a lista de pedidos conta como "vi os pedidos novos" (§6.9). Roda no navegador, depois de a tela aparecer:
// um prefetch do link não marca nada.
import { useEffect } from "react";
import { markOrdersSeenAction } from "../actions";

export function MarkOrdersSeen({ renderedAt }: { renderedAt: string }) {
  useEffect(() => {
    markOrdersSeenAction(renderedAt).catch(() => undefined);
  }, [renderedAt]);
  return null;
}
