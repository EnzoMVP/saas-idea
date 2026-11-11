// Webhook do Mercado Pago: validação do x-signature (pesquisa técnica §14).
import "server-only";
import {
  InvalidWebhookSignatureError,
  WebhookSignatureValidator,
} from "mercadopago";

/** Valida o x-signature do webhook. `dataId` vem da query string, em minúsculas. */
export function validateWebhookSignature(input: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
}): { ok: true } | { ok: false; reason: string } {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret)
    return { ok: false, reason: "MERCADOPAGO_WEBHOOK_SECRET ausente" };
  try {
    WebhookSignatureValidator.validate({
      xSignature: input.xSignature,
      xRequestId: input.xRequestId,
      dataId: input.dataId?.toLowerCase() ?? null,
      secret,
      toleranceSeconds: 300,
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof InvalidWebhookSignatureError)
      return { ok: false, reason: err.reason };
    throw err;
  }
}
