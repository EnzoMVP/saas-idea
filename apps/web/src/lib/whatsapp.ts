// Links wa.me e mensagens prontas de WhatsApp. Compartilhado entre a loja pública, o módulo de pedidos e o painel.
// Nada aqui envia mensagem: só monta links que abrem o WhatsApp da pessoa com o texto preenchido.
//
// Exportações:
//   onlyDigits(s)                         → só os dígitos
//   normalizeBrazilWhatsapp(input)        → "55DDNNNNNNNNN" ou null (aceita com/sem +55, com 0 na frente, com máscara)
//   isValidBrazilWhatsapp(input)          → boolean
//   maskBrazilPhoneInput(input)           → máscara progressiva para <input>: "(11) 99999-8888"
//   formatBrazilPhone(digits)             → exibição: "(11) 99999-8888" (aceita com ou sem DDI 55)
//   waMeLink(phoneDigits, message?)       → "https://wa.me/5511999998888?text=..."
//   buildOrderSubmittedMessage(o)         → cliente → vendedora, logo após enviar o pedido
//   buildStoreContactMessage(o)           → cliente → vendedora, contato genérico (loja/acompanhamento)
//   buildOrderStatusMessage(o)            → vendedora → cliente (painel), avisando mudança de status
import { formatBRL } from "./storefront/format";

export function onlyDigits(s: string): string {
  return s.replace(/\D/g, "");
}

/** DDD válido: dois dígitos de 1 a 9 (11–99). */
function validDdd(ddd: string): boolean {
  return /^[1-9][1-9]$/.test(ddd);
}

/** Número nacional (DDD + assinante) de 10 dígitos (fixo) ou 11 dígitos (celular começando com 9). */
function validNational(n: string): boolean {
  if (!validDdd(n.slice(0, 2))) return false;
  if (n.length === 11) return n[2] === "9";
  if (n.length === 10) return /^[2-5]/.test(n.slice(2));
  return false;
}

/**
 * Normaliza para só dígitos com DDI 55. Retorna null se não parecer um número brasileiro válido.
 * Regras: 12–13 dígitos começando com 55 já têm DDI; zeros à esquerda (0xx) são descartados.
 */
export function normalizeBrazilWhatsapp(input: string): string | null {
  let d = onlyDigits(input);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    return validNational(d.slice(2)) ? d : null;
  }
  d = d.replace(/^0+/, "");
  return validNational(d) ? `55${d}` : null;
}

export function isValidBrazilWhatsapp(input: string): boolean {
  return normalizeBrazilWhatsapp(input) !== null;
}

/** Máscara progressiva enquanto a pessoa digita (ignora DDI). */
export function maskBrazilPhoneInput(input: string): string {
  let d = onlyDigits(input);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = rest.length === 9 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** Exibição de um número salvo (com ou sem DDI). Números estrangeiros saem com "+". */
export function formatBrazilPhone(digits: string): string {
  const d = onlyDigits(digits);
  const national =
    (d.length === 12 || d.length === 13) && d.startsWith("55") ? d.slice(2) : d;
  if (national.length === 10 || national.length === 11)
    return maskBrazilPhoneInput(national);
  return `+${d}`;
}

/** Link wa.me. `phoneDigits` deve vir com DDI (ex.: 5511999998888). */
export function waMeLink(phoneDigits: string, message?: string): string {
  const base = `https://wa.me/${onlyDigits(phoneDigits)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export interface MessageItem {
  productName: string;
  sizeLabel: string;
  quantity: number;
  unitPriceCents: number;
  /** Ex.: ["Arame: Dourado", "Miolo: Floral"]. */
  options?: string[];
}

export interface OrderSubmittedMessageInput {
  storeName: string;
  orderNumber: number;
  customerName: string;
  items: MessageItem[];
  totalCents: number;
  trackingUrl: string;
}

/** Mensagem que a cliente manda para a vendedora logo depois de enviar o pedido. */
export function buildOrderSubmittedMessage(
  o: OrderSubmittedMessageInput,
): string {
  const lines = [
    `Olá, ${o.storeName}! Acabei de enviar o pedido *#${o.orderNumber}* pela sua loja.`,
    "",
    ...o.items.map((it, i) => {
      const head = `${i + 1}. ${it.productName} (${it.sizeLabel}) — ${it.quantity}× ${formatBRL(it.unitPriceCents)}`;
      const opts = it.options?.length ? `\n   ${it.options.join(" · ")}` : "";
      return head + opts;
    }),
    "",
    `*Total: ${formatBRL(o.totalCents)}*`,
    "",
    `Nome: ${o.customerName}`,
    `Acompanhar: ${o.trackingUrl}`,
    "",
    "Como fazemos o pagamento e a entrega?",
  ];
  return lines.join("\n");
}

export interface StoreContactMessageInput {
  storeName: string;
  orderNumber?: number;
  trackingUrl?: string;
}

/** Contato genérico da cliente com a loja (botão da loja, página de acompanhamento, loja sem aceitar pedidos). */
export function buildStoreContactMessage(o: StoreContactMessageInput): string {
  if (o.orderNumber !== undefined) {
    const tail = o.trackingUrl ? `\n${o.trackingUrl}` : "";
    return `Olá, ${o.storeName}! Tenho uma dúvida sobre o meu pedido #${o.orderNumber}.${tail}`;
  }
  return `Olá, ${o.storeName}! Vim pela sua loja e gostaria de fazer um pedido.`;
}

export interface OrderStatusMessageInput {
  customerName: string | null;
  storeName: string;
  orderNumber: number;
  /** Rótulo do status em PT-BR (ex.: "Aprovado"). */
  statusLabel: string;
  trackingUrl?: string;
}

/** Mensagem da vendedora para a cliente (painel → wa.me para o número da cliente). */
export function buildOrderStatusMessage(o: OrderStatusMessageInput): string {
  const hi = o.customerName ? `Olá, ${o.customerName.split(" ")[0]}!` : "Olá!";
  const tail = o.trackingUrl ? `\nAcompanhe aqui: ${o.trackingUrl}` : "";
  return `${hi} Aqui é da ${o.storeName}. Seu pedido #${o.orderNumber} está: *${o.statusLabel}*.${tail}`;
}
