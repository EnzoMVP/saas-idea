// WhatsApp: normalização de número e links wa.me com mensagem pronta (§4.2 passo 9, §6.8).
// Sem WhatsApp automático: tudo é link que a pessoa abre e envia.

import type { OrderStatus } from "./index";
import { formatBrl } from "./pricing";

/**
 * Normaliza para só dígitos com DDI 55 (ex.: "(11) 99999-8888" → "5511999998888").
 * Aceita número brasileiro com DDD (10 ou 11 dígitos), com ou sem +55 e com o 0 de longa distância.
 * Devolve null se não parecer um número brasileiro válido.
 */
export function normalizeWhatsapp(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 0) return null;
  // "0 11 9..." (prefixo de longa distância) ou "0xx11...": remove zeros à esquerda.
  digits = digits.replace(/^0+/, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13))
    digits = digits.slice(2);
  if (digits.length !== 10 && digits.length !== 11) return null;
  const ddd = digits.slice(0, 2);
  if (!/^[1-9][1-9]$/.test(ddd)) return null;
  const local = digits.slice(2);
  // Celular com 9 dígitos começa com 9; fixo com 8 dígitos começa com 2–5.
  if (local.length === 9 && !local.startsWith("9")) return null;
  if (local.length === 8 && !/^[2-9]/.test(local)) return null;
  return `55${digits}`;
}

/** "5511999998888" → "(11) 99999-8888". */
export function formatWhatsapp(normalized: string): string {
  const d = normalized.startsWith("55") ? normalized.slice(2) : normalized;
  if (d.length === 11)
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return normalized;
}

/** Link wa.me com mensagem pronta. `phone` = só dígitos com DDI. */
export function whatsappLink(phone: string, message?: string): string {
  const base = `https://wa.me/${phone.replace(/\D/g, "")}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export interface OrderMessageItem {
  quantity: number;
  productName: string;
  sizeLabel: string;
}

function describeItems(items: readonly OrderMessageItem[]): string {
  return items
    .map((i) => `${i.quantity}× ${i.productName} ${i.sizeLabel}`.trim())
    .join(", ");
}

/** Mensagem da cliente para a vendedora logo após o envio (tela de sucesso). */
export function sellerOrderMessage(input: {
  orderNumber: number;
  items: readonly OrderMessageItem[];
  totalCents: number;
  trackingUrl: string;
}): string {
  return (
    `Oi! Fiz o pedido #${input.orderNumber} na sua loja: ${describeItems(input.items)}. ` +
    `Total ${formatBrl(input.totalCents)}. Acompanhar: ${input.trackingUrl}`
  );
}

function firstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first ? ` ${first}` : "";
}

/** Mensagem da vendedora para a cliente ("Avisar cliente"), conforme o status atual. */
export function customerStatusMessage(
  status: OrderStatus,
  input: {
    customerName: string | null;
    orderNumber: number;
    storeName: string;
    trackingUrl: string;
    totalCents?: number;
  },
): string {
  const hi = `Oi${firstName(input.customerName)}! Aqui é da ${input.storeName}.`;
  const n = `#${input.orderNumber}`;
  const link = `Acompanhe por aqui: ${input.trackingUrl}`;
  const total =
    input.totalCents !== undefined
      ? ` Total: ${formatBrl(input.totalCents)}.`
      : "";
  switch (status) {
    case "awaiting_approval":
    case "awaiting_credits":
      return `${hi} Recebi seu pedido ${n}!${total} Vamos combinar o pagamento? ${link}`;
    case "approved":
      return `${hi} Seu pedido ${n} foi aprovado e já vai para a produção. ${link}`;
    case "in_production":
      return `${hi} Seu pedido ${n} está em produção! Aviso assim que ficar pronto. ${link}`;
    case "delivered":
      return `${hi} Seu pedido ${n} foi entregue. Obrigada pela compra! ${link}`;
    case "rejected":
      return `${hi} Não vou conseguir fazer o pedido ${n}. Podemos conversar? ${link}`;
    case "cancelled":
      return `${hi} Vi que o pedido ${n} foi cancelado. Se quiser, é só refazer pela loja. ${link}`;
    case "expired":
      return `${hi} O pedido ${n} expirou sem confirmação. Ainda tem interesse? ${link}`;
  }
}
