// Webhook do Mercado Pago (Orders API). Fluxo seguro (pesquisa técnica §14):
// valida x-signature → consulta a order na API → credita com idempotência (pagamento travado +
// índice único no extrato). Erro inesperado devolve 500 para o Mercado Pago tentar de novo.
import { applyPaymentUpdate, isOrdersError } from "@capaki/orders";
import type { NextRequest } from "next/server";
import {
  fetchProviderOrder,
  mercadoPagoEnabled,
  validateWebhookSignature,
} from "@/lib/payments/mercadopago";

interface WebhookBody {
  type?: string;
  action?: string;
  data?: { id?: string };
}

export async function POST(request: NextRequest): Promise<Response> {
  const url = request.nextUrl;
  const body = (await request.json().catch(() => ({}))) as WebhookBody;
  const dataId = url.searchParams.get("data.id") ?? body.data?.id ?? null;
  const type = url.searchParams.get("type") ?? body.type ?? null;

  const signature = validateWebhookSignature({
    xSignature: request.headers.get("x-signature"),
    xRequestId: request.headers.get("x-request-id"),
    dataId,
  });
  if (!signature.ok) {
    console.warn(`[mercadopago] assinatura inválida: ${signature.reason}`);
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }
  if (type !== "order" || !dataId || !mercadoPagoEnabled())
    return Response.json({ ignored: true });

  try {
    const update = await fetchProviderOrder(dataId);
    if (!update) return Response.json({ pending: true });
    const res = await applyPaymentUpdate(update);
    return Response.json({
      status: res.payment.status,
      credited: res.credited,
    });
  } catch (err) {
    // Regra de negócio (pagamento desconhecido, valor divergente): não adianta repetir; fica no log
    // para o admin conferir no painel do Mercado Pago.
    if (isOrdersError(err)) {
      console.error(
        `[mercadopago] order ${dataId}: ${err.code} ${err.message}`,
      );
      return Response.json({ ignored: true, reason: err.code });
    }
    console.error("[mercadopago] falha ao processar webhook", err);
    return Response.json({ error: "retry" }, { status: 500 });
  }
}
