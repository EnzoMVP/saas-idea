"use server";

// Plano mensal (§5.5): subir/descer de plano, trocar o cartão, cancelar e assinar de novo.
import { findCreditPack, formatBrl } from "@capaki/domain";
import {
  type CardTokenInput,
  cancelSubscription,
  changePlan,
  isOrdersError,
  isProviderAuthError,
  isProviderRefusal,
  type PlanChangeResult,
  ProviderError,
  resubscribe,
  type SubscribeResult,
  updateSubscriptionCard,
} from "@capaki/orders";
import { formatChargeDate } from "@capaki/orders/notify";
import { refresh } from "next/cache";
import { z } from "zod";
import type {
  BrickCard,
  CardActionResult,
} from "@/components/billing/card-brick";
import { requireSeller } from "@/lib/auth/session";
import { subscriptionBackUrl, webhookUrl } from "@/lib/billing/urls";

const CARD_REFUSED =
  "O Mercado Pago não aceitou este cartão. Confira os dados ou tente outro cartão.";

const cardSchema = z.object({
  token: z.string().min(8).max(200),
  paymentMethodId: z.string().regex(/^[a-z0-9_]{2,30}$/),
  issuerId: z.string().max(30).nullable(),
  last4: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
});

function parseCard(card: BrickCard | null | undefined): CardTokenInput | null {
  const parsed = cardSchema.safeParse(card);
  return parsed.success ? parsed.data : null;
}

async function run<T>(
  fn: () => Promise<T>,
  message: (value: T) => CardActionResult,
): Promise<CardActionResult> {
  try {
    const value = await fn();
    refresh();
    return message(value);
  } catch (err) {
    if (isOrdersError(err)) return { ok: false, message: err.message };
    if (err instanceof ProviderError) {
      console.error("[plano] Mercado Pago recusou", err.status, err.body);
      return {
        ok: false,
        message: isProviderAuthError(err)
          ? "Não conseguimos processar pagamentos agora e nada foi cobrado. Tente de novo mais tarde."
          : isProviderRefusal(err)
            ? CARD_REFUSED
            : "O Mercado Pago não respondeu. Tente de novo em instantes.",
      };
    }
    console.error("[plano] falha", err);
    return {
      ok: false,
      message: "Não deu certo agora. Tente de novo em instantes.",
    };
  }
}

function changeMessage(res: PlanChangeResult): CardActionResult {
  switch (res.status) {
    case "scheduled":
      return {
        ok: true,
        message: `Combinado: a partir da próxima cobrança o seu plano é o ${res.pack.name} (${formatBrl(res.pack.priceCents)}/mês).`,
      };
    case "kept":
      return {
        ok: true,
        message: `Você continua no plano ${res.pack.name}.`,
      };
    case "approved":
      return {
        ok: true,
        message: `Pronto: plano ${res.pack.name} ativo e +${res.quote.credits} créditos no seu saldo.`,
      };
    case "pending":
      return {
        ok: true,
        message:
          "Pagamento em processamento no Mercado Pago. O plano novo vale assim que ele confirmar.",
      };
    case "rejected":
      return { ok: false, message: `${CARD_REFUSED} Nada mudou no seu plano.` };
  }
}

function subscribeMessage(res: SubscribeResult): CardActionResult {
  switch (res.status) {
    case "approved":
      return {
        ok: true,
        message: "Pagamento aprovado: plano ativo e créditos no saldo.",
      };
    case "processing":
      return {
        ok: true,
        message:
          "Assinatura feita. Os créditos entram assim que o Mercado Pago confirmar o pagamento.",
      };
    case "scheduled":
      return {
        ok: true,
        message: `Plano assinado. A primeira cobrança é em ${formatChargeDate(res.startDate)}, quando acaba o mês que você já pagou.`,
      };
    case "rejected":
      return { ok: false, message: `${CARD_REFUSED} Nada foi cobrado.` };
  }
}

export async function cancelPlanAction(): Promise<CardActionResult> {
  const { store } = await requireSeller();
  return run(
    () => cancelSubscription(store.id),
    (sub) => ({
      ok: true,
      message:
        sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > Date.now()
          ? `Plano cancelado. Nada mais será cobrado; seus créditos continuam no saldo e o mês pago vale até ${formatChargeDate(sub.currentPeriodEnd)}.`
          : "Plano cancelado. Nada mais será cobrado e os créditos que você tem continuam no saldo.",
    }),
  );
}

/** Descer (sem cartão) ou subir (com o cartão para pagar a diferença). */
export async function changePlanAction(
  packKey: string,
  card?: BrickCard | null,
): Promise<CardActionResult> {
  const session = await requireSeller();
  if (!findCreditPack(packKey))
    return { ok: false, message: "Plano inválido." };
  const parsed = card ? parseCard(card) : null;
  if (card && !parsed)
    return { ok: false, message: "Dados do cartão incompletos." };
  return run(
    () =>
      changePlan({
        storeId: session.store.id,
        email: session.email,
        packKey,
        card: parsed,
        notificationUrl: webhookUrl(),
      }),
    changeMessage,
  );
}

export async function resubscribeAction(
  packKey: string,
  card: BrickCard,
): Promise<CardActionResult> {
  const session = await requireSeller();
  const parsed = parseCard(card);
  if (!findCreditPack(packKey) || !parsed)
    return { ok: false, message: "Dados do cartão incompletos." };
  return run(
    () =>
      resubscribe({
        storeId: session.store.id,
        userId: session.userId,
        email: session.email,
        packKey,
        card: parsed,
        backUrl: subscriptionBackUrl(),
      }),
    subscribeMessage,
  );
}

export async function updateCardAction(
  card: BrickCard,
): Promise<CardActionResult> {
  const { store } = await requireSeller();
  const parsed = parseCard(card);
  if (!parsed) return { ok: false, message: "Dados do cartão incompletos." };
  return run(
    () => updateSubscriptionCard({ storeId: store.id, card: parsed }),
    () => ({
      ok: true,
      message: "Cartão trocado. As próximas cobranças saem nele.",
    }),
  );
}
