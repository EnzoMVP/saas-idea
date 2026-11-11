// Endereços que o Mercado Pago recebe (assinatura e diferença do upgrade).
import { APP_URL } from "@/lib/brand";

/** Volta da assinatura (`back_url` do preapproval). */
export const subscriptionBackUrl = (path = "/painel/creditos") =>
  new URL(path, APP_URL).toString();

/** Webhook para o pagamento da diferença ao subir de plano: só em HTTPS (o Mercado Pago recusa http). */
export function webhookUrl(): string | null {
  const url = new URL("/api/webhooks/mercadopago", APP_URL);
  return url.protocol === "https:" ? url.toString() : null;
}
