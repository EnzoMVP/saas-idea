// Validação do formulário de finalização e mensagens de erro amigáveis do envio do pedido.
import type { SubmitOrderError } from "../orders/contract";
import { isValidBrazilWhatsapp } from "../whatsapp";

export interface CheckoutFields {
  customerName: string;
  customerWhatsapp: string;
}

export type CheckoutFieldErrors = Partial<Record<keyof CheckoutFields, string>>;

export function validateCheckout(f: CheckoutFields): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};
  const name = f.customerName.trim();
  if (name.length < 2) errors.customerName = "Informe seu nome.";
  else if (name.length > 80) errors.customerName = "Use no máximo 80 letras.";
  if (!f.customerWhatsapp.trim())
    errors.customerWhatsapp = "Informe seu WhatsApp com DDD.";
  else if (!isValidBrazilWhatsapp(f.customerWhatsapp))
    errors.customerWhatsapp =
      "Confira o número: DDD + número, ex.: (11) 99999-8888.";
  return errors;
}

export interface FriendlyError {
  title: string;
  description: string;
  /** Mostrar o botão de falar com a vendedora no WhatsApp. */
  showSellerWhatsapp: boolean;
  /** Recarregar o carrinho (preços/itens mudaram). */
  refreshCart: boolean;
}

export function friendlySubmitError(
  error: SubmitOrderError | "network",
): FriendlyError {
  switch (error) {
    case "invalid_input":
      return {
        title: "Confira seus dados",
        description:
          "Algum campo não está certo. Revise o nome, o WhatsApp e os itens.",
        showSellerWhatsapp: false,
        refreshCart: false,
      };
    case "captcha_failed":
      return {
        title: "Não conseguimos confirmar o envio",
        description:
          "Foi só uma verificação de segurança. Toque em enviar de novo.",
        showSellerWhatsapp: false,
        refreshCart: false,
      };
    case "store_unavailable":
      return {
        title: "Loja indisponível",
        description: "Esta loja não está disponível no momento.",
        showSellerWhatsapp: false,
        refreshCart: false,
      };
    case "store_not_accepting":
      return {
        title: "A loja não está aceitando pedidos agora",
        description:
          "Esta loja não está aceitando pedidos pelo site no momento. Fale com a vendedora pelo WhatsApp.",
        showSellerWhatsapp: true,
        refreshCart: false,
      };
    case "too_many_pending":
      return {
        title: "Você já tem pedidos em análise",
        description:
          "Aguarde a vendedora responder os pedidos que você já enviou ou fale com ela pelo WhatsApp.",
        showSellerWhatsapp: true,
        refreshCart: false,
      };
    case "item_unavailable":
      return {
        title: "Algum item mudou",
        description:
          "Um produto, tamanho ou opção do seu carrinho não está mais disponível. Revise o carrinho e tente de novo.",
        showSellerWhatsapp: false,
        refreshCart: true,
      };
    case "network":
      return {
        title: "Sem conexão",
        description:
          "Não conseguimos enviar. Confira sua internet e tente de novo — seu carrinho continua salvo.",
        showSellerWhatsapp: false,
        refreshCart: false,
      };
  }
}
