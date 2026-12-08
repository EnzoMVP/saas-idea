// Regras de negócio puras (sem I/O). Ver docs/ESPECIFICACAO.md §5.

export const ORDER_STATUSES = [
  "awaiting_credits", // aguardando créditos (em espera, sem reserva)
  "awaiting_approval", // aguardando aprovação (créditos reservados)
  "approved", // aprovado (crédito consumido, PDF gerado)
  "in_production", // em produção
  "delivered", // entregue (arquivos pesados apagados)
  "rejected", // recusado pela vendedora
  "cancelled", // cancelado pela cliente
  "expired", // expirado (7 dias sem aprovação)
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_credits: "Em espera (sem créditos)",
  awaiting_approval: "Aguardando aprovação",
  approved: "Aprovado",
  in_production: "Em produção",
  delivered: "Entregue",
  rejected: "Recusado",
  cancelled: "Cancelado",
  expired: "Expirado",
};

export const PENDING_EXPIRY_DAYS = 7;
export const MAX_HELD_ITEMS_PER_STORE = 10;
export const MAX_PENDING_PER_CUSTOMER = 3;
export const MAX_PENDING_PER_STORE = 50;
export const LOW_BALANCE_THRESHOLD = 5;
export const SLUG_CHANGE_COOLDOWN_DAYS = 30;
export const OLD_SLUG_REDIRECT_DAYS = 90;

export const CREDIT_ENTRY_KINDS = [
  "purchase", // compra (+saldo)
  "manual_adjustment", // ajuste do admin (+/-, motivo obrigatório)
  "reserve", // reserva no envio do pedido (+reservado)
  "release", // liberação (recusa/cancelamento/expiração) (-reservado)
  "consume", // consumo na aprovação (-reservado, -saldo)
  "coupon_bonus", // bônus do cupom de criadora na primeira compra (+saldo, uma vez por loja)
  "trial_credit", // créditos do mês grátis por convite (+saldo, uma vez por loja; §5.4.4)
  "trial_expired", // fim do mês grátis sem assinatura: sai o que sobrou dos créditos do convite (-saldo)
] as const;
export type CreditEntryKind = (typeof CREDIT_ENTRY_KINDS)[number];

export interface CreditPack {
  key: string;
  /** Nome exibido (Inicial, Popular, Escala). */
  name: string;
  credits: number;
  priceCents: number;
  highlighted?: boolean;
}

export const CREDIT_PACKS: CreditPack[] = [
  { key: "p30", name: "Inicial", credits: 30, priceCents: 8990 },
  {
    key: "p80",
    name: "Popular",
    credits: 80,
    priceCents: 15990,
    highlighted: true,
  },
  { key: "p400", name: "Escala", credits: 400, priceCents: 59900 },
];

/** Créditos de um pedido: 1 por item (configuração única), independente da quantidade. */
export function creditsForOrder(
  items: ReadonlyArray<{ quantity: number }>,
): number {
  return items.length;
}

export const RESERVED_SLUGS = [
  "admin",
  "api",
  "app",
  "www",
  "painel",
  "entrar",
  "cadastro",
  "comecar",
  "sair",
  "login",
  "logout",
  "pedido",
  "pedidos",
  "loja",
  "lojas",
  "termos",
  "privacidade",
  "ajuda",
  "suporte",
  "precos",
  "escolher-pacote",
  "volta",
  "contato",
  "planos",
  "blog",
  "static",
  "assets",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "manifest.webmanifest",
  "pwa-icon",
  "opengraph-image",
  "recuperar-senha",
  "dev",
  "sw.js",
  "webhooks",
  "contato",
  "sobre",
];

/** Lojas da própria plataforma (loja de demonstração da landing, §4.8): existem, mas nenhuma vendedora pode usar o link. */
export const PLATFORM_STORE_SLUGS: readonly string[] = ["capricha"];

export * from "./account";
export * from "./business-metrics";

export * from "./coupons";
export * from "./credits";
export * from "./design-rules";
export * from "./expiry";
export * from "./options";
export * from "./order-status";
export * from "./pricing";
export * from "./savings";
export * from "./store-purchase";
export * from "./subscription";
export * from "./trial";
export * from "./whatsapp";
export * from "./winback";
