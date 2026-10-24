// Envio do pedido pela cliente. Contrato: ./contract.ts e ./README.md.
// Regras e transação em @capaki/orders (placeOrder); aqui: captcha, URL pública e enfileiramento.
import "server-only";
import { dispatchJobs, placeOrder } from "@capaki/orders";
import { APP_URL } from "@/lib/brand";
import { verifyTurnstile } from "@/lib/turnstile";
import type { SubmitOrderInput, SubmitOrderResult } from "./contract";

export async function submitOrder(
  input: SubmitOrderInput,
  ctx: { ip: string },
): Promise<SubmitOrderResult> {
  const captcha = await verifyTurnstile(input.turnstileToken, ctx.ip);
  if (!captcha.success)
    return {
      ok: false,
      error: "captcha_failed",
      message:
        "Não conseguimos confirmar que você não é um robô. Tente de novo.",
    };

  const { result, jobs } = await placeOrder(
    {
      storeSlug: input.storeSlug,
      items: input.items,
      customerName: input.customerName,
      customerWhatsapp: input.customerWhatsapp,
    },
    { ip: ctx.ip, appUrl: APP_URL },
  );
  await dispatchJobs(jobs);
  if (!result.ok) return result;
  return {
    ok: true,
    orderNumber: result.orderNumber,
    trackingToken: result.trackingToken,
    status: result.status,
    totalCents: result.totalCents,
    sellerWhatsappLink: result.sellerWhatsappLink,
  };
}
