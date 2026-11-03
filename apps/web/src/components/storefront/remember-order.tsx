"use client";
import { useEffect } from "react";
import { rememberOrder } from "@/lib/storefront/my-orders-store";

/**
 * Página de acompanhamento: quem abre o link secreto neste aparelho passa a ver o pedido em
 * "Meus pedidos" da loja (ex.: pediu pelo Instagram e abriu o link no navegador). Não renderiza nada.
 */
export function RememberOrder({
  storeId,
  token,
  number,
  submittedAt,
  totalCents,
}: {
  storeId: string;
  token: string;
  number: number;
  submittedAt: string;
  totalCents: number;
}) {
  useEffect(() => {
    rememberOrder(storeId, { token, number, submittedAt, totalCents });
  }, [storeId, token, number, submittedAt, totalCents]);
  return null;
}
