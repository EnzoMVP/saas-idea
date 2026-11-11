"use server";

// Plano mensal (§5.5): trocar de plano, cancelar/reativar e o cartão.
import { findCreditPack, formatBrl } from "@capaki/domain";
import {
  cancelPlan,
  changePlan,
  isOrdersError,
  type PlanChargeResult,
  ProviderError,
  recurringProviderEnabled,
  recurringSimulationEnabled,
  removeAutoRenewCard,
  resumePlan,
  saveAutoRenewCard,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { BRAND_NAME } from "@/lib/brand";

export interface AutoRenewActionResult {
  ok: boolean;
  message: string;
}

const CARD_REFUSED =
  "O Mercado Pago não aceitou este cartão. Confira os dados ou tente outro cartão.";

async function run<T>(
  fn: () => Promise<T>,
  okMessage: (value: T) => AutoRenewActionResult,
): Promise<AutoRenewActionResult> {
  try {
    const value = await fn();
    refresh();
    return okMessage(value);
  } catch (err) {
    if (isOrdersError(err)) return { ok: false, message: err.message };
    if (err instanceof ProviderError) {
      console.error("[plano] Mercado Pago recusou", err.status, err.body);
      return { ok: false, message: CARD_REFUSED };
    }
    console.error("[plano] falha", err);
    return {
      ok: false,
      message: "Não deu certo agora. Tente de novo em instantes.",
    };
  }
}

/** Mensagem da cobrança feita na hora (troca para plano maior ou reativação). */
function chargeMessage(res: PlanChargeResult): AutoRenewActionResult {
  switch (res.status) {
    case "resumed":
      return {
        ok: true,
        message: "Plano reativado. A próxima cobrança fica para o vencimento.",
      };
    case "scheduled":
      return {
        ok: true,
        message: `Combinado: a partir do próximo vencimento o seu plano é o ${res.pack.name} (${formatBrl(res.pack.priceCents)}/mês).`,
      };
    case "approved":
      return {
        ok: true,
        message: `Pagamento aprovado: plano ${res.pack.name} ativo e ${res.pack.credits} créditos adicionados. O mês recomeça hoje.`,
      };
    case "pending":
      return {
        ok: true,
        message:
          "Pagamento em processamento no Mercado Pago. Os créditos entram assim que ele confirmar.",
      };
    case "rejected":
      return { ok: false, message: `${CARD_REFUSED} Nada mudou no seu plano.` };
  }
}

export async function cancelPlanAction(): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  return run(
    () => cancelPlan(store.id),
    () => ({
      ok: true,
      message:
        "Plano cancelado. Nada mais será cobrado e os créditos que você tem continuam no saldo.",
    }),
  );
}

export async function resumePlanAction(): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  return run(() => resumePlan(store.id), chargeMessage);
}

export async function changePlanAction(
  packKey: string,
): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  if (!findCreditPack(packKey))
    return { ok: false, message: "Plano inválido." };
  return run(() => changePlan(store.id, packKey), chargeMessage);
}

const cardSchema = z.object({
  token: z.string().min(8).max(200),
  paymentMethodId: z.string().regex(/^[a-z0-9_]{2,30}$/),
  paymentTypeId: z.enum(["credit_card", "debit_card", "prepaid_card"]),
  last4: z.string().regex(/^\d{4}$/),
});

export type CardInput = z.input<typeof cardSchema>;

export async function saveAutoRenewCardAction(
  input: CardInput,
): Promise<AutoRenewActionResult> {
  const session = await requireSeller();
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: "Dados do cartão incompletos." };
  if (!recurringProviderEnabled() && !recurringSimulationEnabled())
    return {
      ok: false,
      message: "Cadastro de cartão indisponível no momento.",
    };
  return run(
    () =>
      saveAutoRenewCard({
        storeId: session.store.id,
        email: session.email,
        card: parsed.data,
        statementDescriptor: BRAND_NAME.toUpperCase(),
        fallbackPackKey: "p80",
      }),
    () => ({
      ok: true,
      message: "Cartão salvo. As próximas mensalidades saem nele.",
    }),
  );
}

export async function removeAutoRenewCardAction(): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  return run(
    () => removeAutoRenewCard(store.id),
    () => ({
      ok: true,
      message:
        "Cartão removido e plano cancelado. Os créditos que você tem continuam no saldo.",
    }),
  );
}
