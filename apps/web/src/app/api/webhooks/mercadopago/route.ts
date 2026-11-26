// Webhook do Mercado Pago (assinatura mensal, §5.5). Fluxo seguro (pesquisa técnica §14):
// valida x-signature → registra o aviso → consulta o recurso na API (nunca confia no corpo) → aplica com
// idempotência (um pagamento por fatura, pagamento travado + índice único no extrato).
// Tópicos: subscription_preapproval (assinatura), subscription_authorized_payment (cobrança mensal) e
// payment (diferença paga ao subir de plano). Erro inesperado devolve 500 para o Mercado Pago repetir.
// Recurso que o Mercado Pago diz não existir (404, ex.: "Simular notificação" com id 123456) é ignorado
// com 200: repetir não adianta, e um aviso real perdido é recuperado pela conciliação do worker.
import {
  isOrdersError,
  ProviderError,
  processMercadoPagoNotification,
  subscriptionProviderEnabled,
} from "@capaki/orders";
import type { NextRequest } from "next/server";
import { validateWebhookSignature } from "@/lib/billing/webhook";

interface WebhookBody {
  type?: string;
  topic?: string;
  action?: string;
  data?: { id?: string | number };
}

const TOPICS = new Set([
  "subscription_preapproval",
  "subscription_authorized_payment",
  "payment",
]);

export async function POST(request: NextRequest): Promise<Response> {
  const url = request.nextUrl;
  const body = (await request.json().catch(() => ({}))) as WebhookBody;
  const rawId = url.searchParams.get("data.id") ?? body.data?.id ?? null;
  const dataId = rawId === null ? null : String(rawId);
  const type =
    url.searchParams.get("type") ??
    url.searchParams.get("topic") ??
    body.type ??
    body.topic ??
    null;

  const signature = validateWebhookSignature({
    xSignature: request.headers.get("x-signature"),
    xRequestId: request.headers.get("x-request-id"),
    dataId,
  });
  if (!signature.ok) {
    console.warn(`[mercadopago] assinatura inválida: ${signature.reason}`);
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }
  if (!type || !TOPICS.has(type) || !dataId || !subscriptionProviderEnabled())
    return Response.json({ ignored: true });

  try {
    const res = await processMercadoPagoNotification({
      topic: type,
      resourceId: dataId,
    });
    return Response.json(res);
  } catch (err) {
    // Regra de negócio (assinatura/pagamento desconhecido, valor divergente): repetir não adianta;
    // fica no log e em webhook_events para conferir no painel do Mercado Pago.
    if (isOrdersError(err)) {
      console.error(
        `[mercadopago] ${type} ${dataId}: ${err.code} ${err.message}`,
      );
      return Response.json({ ignored: true, reason: err.code });
    }
    if (err instanceof ProviderError && err.status === 404) {
      console.warn(
        `[mercadopago] ${type} ${dataId}: não existe no Mercado Pago`,
      );
      return Response.json({ ignored: true, reason: "not_found" });
    }
    console.error("[mercadopago] falha ao processar webhook", err);
    return Response.json({ error: "retry" }, { status: 500 });
  }
}
