"use server";
// Conta e dados (§7): encerrar e reabrir a conta, apagar dados de uma cliente pelo WhatsApp.

import { isCloseAccountConfirmed } from "@capaki/domain";
import {
  closeStoreAccount,
  eraseCustomerDataByWhatsapp,
  isOrdersError,
  reopenStoreAccount,
} from "@capaki/orders";
import { refresh } from "next/cache";
import { requireSeller } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";

async function guard<T extends object>(
  fn: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const res = await fn();
    refresh();
    return { ok: true, ...res };
  } catch (err) {
    if (isOrdersError(err)) return fail(err.message);
    console.error("[conta] ação falhou", err);
    return fail("Algo deu errado. Tente de novo em instantes.");
  }
}

export async function closeAccountAction(
  confirmation: string,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (!isCloseAccountConfirmed(String(confirmation ?? "")))
    return fail("Digite ENCERRAR para confirmar.");
  return guard(async () => {
    await closeStoreAccount({ storeId: store.id });
    return {};
  });
}

export async function reopenAccountAction(): Promise<ActionResult> {
  const { store } = await requireSeller();
  return guard(async () => {
    await reopenStoreAccount({ storeId: store.id });
    return {};
  });
}

export async function eraseByWhatsappAction(
  whatsapp: string,
): Promise<ActionResult<{ erased: number }>> {
  const session = await requireSeller();
  return guard(async () => {
    const res = await eraseCustomerDataByWhatsapp({
      storeId: session.store.id,
      whatsapp: String(whatsapp ?? ""),
      actorUserId: session.userId,
    });
    return { erased: res.erasedOrderIds.length };
  });
}
