// Contrato entre a loja pública (checkout/acompanhamento) e o módulo de pedidos.
// Implementação: src/lib/orders/*.ts (dono: módulo de pedidos e créditos).
import type { CoverDesign } from "@capaki/print-engine";

/** Item do carrinho, montado no navegador e validado de novo no servidor (preço e opções vêm do banco). */
export interface CartItem {
  /** id local do carrinho (para editar/remover antes de enviar). */
  localId: string;
  productId: string;
  productSizeId: string;
  mode: "ready_design" | "diy";
  /** Modelo pronto de origem (mode = ready_design). */
  designId?: string;
  design: CoverDesign;
  /** groupId → optionId escolhida. */
  optionIds: Record<string, string>;
  quantity: number;
}

export interface SubmitOrderInput {
  storeSlug: string;
  items: CartItem[];
  customerName: string;
  /** Como digitado; o servidor normaliza para só dígitos com DDI 55. */
  customerWhatsapp: string;
  turnstileToken: string;
}

export type SubmitOrderError =
  | "invalid_input"
  | "captcha_failed"
  | "store_unavailable" // loja suspensa/inexistente
  | "store_not_accepting" // sem crédito e limite de espera atingido
  | "too_many_pending" // limite por WhatsApp/IP ou por loja
  | "item_unavailable"; // produto/tamanho/opção/capa removidos

export type SubmitOrderResult =
  | {
      ok: true;
      orderNumber: number;
      trackingToken: string;
      status: "awaiting_approval" | "awaiting_credits";
      totalCents: number;
      /** Link wa.me para a cliente falar com a vendedora, com a mensagem pronta. */
      sellerWhatsappLink: string;
    }
  | { ok: false; error: SubmitOrderError; message: string };
