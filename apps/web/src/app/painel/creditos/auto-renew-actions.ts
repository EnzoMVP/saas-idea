"use server";

// Renovação automática de créditos (§5.5): liga/desliga, pacote e cartão.
import { findCreditPack } from "@capaki/domain";
import {
  isOrdersError,
  ProviderError,
  recurringProviderEnabled,
  recurringSimulationEnabled,
  removeAutoRenewCard,
  saveAutoRenewCard,
  setAutoRenewEnabled,
  setAutoRenewPack,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireSeller } from "@/lib/auth/session";
import { BRAND_NAME } from "@/lib/brand";

export interface AutoRenewActionResult {
  ok: boolean;
  message: string;
}

async function run(
  fn: () => Promise<void>,
  okMessage: string,
): Promise<AutoRenewActionResult> {
  try {
    await fn();
    refresh();
    return { ok: true, message: okMessage };
  } catch (err) {
    if (isOrdersError(err)) return { ok: false, message: err.message };
    if (err instanceof ProviderError) {
      console.error("[renovação] Mercado Pago recusou", err.status, err.body);
      return {
        ok: false,
        message:
          "O Mercado Pago não aceitou este cartão. Confira os dados ou tente outro cartão.",
      };
    }
    console.error("[renovação] falha", err);
    return {
      ok: false,
      message: "Não deu certo agora. Tente de novo em instantes.",
    };
  }
}

export async function setAutoRenewEnabledAction(
  enabled: boolean,
): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  return run(
    () => setAutoRenewEnabled(store.id, enabled),
    enabled
      ? "Renovação automática ativada."
      : "Renovação automática desativada. Nenhuma cobrança será feita.",
  );
}

/** Liga já escolhendo o pacote (primeira vez no painel, sem configuração ainda). */
export async function enableAutoRenewWithPackAction(
  packKey: string,
): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  if (!findCreditPack(packKey))
    return { ok: false, message: "Pacote inválido." };
  return run(
    () => setAutoRenewEnabled(store.id, true, packKey),
    "Renovação automática ativada.",
  );
}

export async function setAutoRenewPackAction(
  packKey: string,
): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  const pack = findCreditPack(packKey);
  if (!pack) return { ok: false, message: "Pacote inválido." };
  return run(
    () => setAutoRenewPack(store.id, pack.key),
    `As próximas renovações serão do pacote ${pack.name}.`,
  );
}

const cardSchema = z.object({
  token: z.string().min(8).max(200),
  paymentMethodId: z.string().regex(/^[a-z0-9_]{2,30}$/),
  paymentTypeId: z.enum(["credit_card", "debit_card", "prepaid_card"]),
  last4: z.string().regex(/^\d{4}$/),
  packKey: z.string(),
});

export async function saveAutoRenewCardAction(
  input: z.input<typeof cardSchema>,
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
  const { packKey, ...card } = parsed.data;
  return run(
    () =>
      saveAutoRenewCard({
        storeId: session.store.id,
        email: session.email,
        card,
        statementDescriptor: BRAND_NAME.toUpperCase(),
        fallbackPackKey: findCreditPack(packKey)?.key ?? "p80",
      }),
    "Cartão cadastrado. A renovação automática está ativada.",
  );
}

export async function removeAutoRenewCardAction(): Promise<AutoRenewActionResult> {
  const { store } = await requireSeller();
  return run(
    () => removeAutoRenewCard(store.id),
    "Cartão removido e renovação automática desativada.",
  );
}
