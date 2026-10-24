"use server";

import { revalidatePath } from "next/cache";
// TODO(integração): trocar pelo `adjustCredits` de "@/lib/credits/ledger" (mesma assinatura).
import { adjustCredits, CreditAdjustmentError } from "@/lib/admin/credits-stub";
import { assertAdmin } from "@/lib/admin/guard";
import { setStoreStatus } from "@/lib/admin/queries";
import {
  parseCreditAdjustment,
  parseStoreStatusChange,
} from "@/lib/admin/validation";

export interface AdminFormState {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Partial<Record<string, string>>;
  /** Muda a cada sucesso para o formulário se limpar. */
  nonce?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function adjustCreditsAction(
  storeId: string,
  _prev: AdminFormState,
  form: FormData,
): Promise<AdminFormState> {
  const admin = await assertAdmin();
  if (!UUID.test(storeId))
    return { status: "error", message: "Loja inválida." };

  const parsed = parseCreditAdjustment(form);
  if (!parsed.ok) {
    return {
      status: "error",
      message: "Confira os campos destacados.",
      errors: parsed.errors,
    };
  }
  try {
    const { balance, reserved } = await adjustCredits(
      storeId,
      parsed.value.delta,
      parsed.value.reason,
      admin.userId,
    );
    revalidatePath(`/admin/lojas/${storeId}`);
    const verb = parsed.value.delta > 0 ? "adicionados" : "removidos";
    return {
      status: "success",
      message: `${Math.abs(parsed.value.delta)} crédito(s) ${verb}. Saldo: ${balance} (disponível ${balance - reserved}).`,
      nonce: Date.now(),
    };
  } catch (err) {
    if (err instanceof CreditAdjustmentError) {
      return { status: "error", message: err.message };
    }
    throw err;
  }
}

export async function setStoreStatusAction(
  storeId: string,
  _prev: AdminFormState,
  form: FormData,
): Promise<AdminFormState> {
  const admin = await assertAdmin();
  if (!UUID.test(storeId))
    return { status: "error", message: "Loja inválida." };

  const parsed = parseStoreStatusChange(form);
  if (!parsed.ok) {
    return {
      status: "error",
      message: "Confira os campos destacados.",
      errors: parsed.errors,
    };
  }
  const result = await setStoreStatus(
    storeId,
    parsed.value.status,
    parsed.value.reason,
    admin.userId,
  );
  if (result === "not_found") {
    return { status: "error", message: "Loja não encontrada." };
  }
  if (result === "unchanged") {
    return {
      status: "error",
      message: "A loja já está nesse status. Atualize a página.",
    };
  }
  revalidatePath(`/admin/lojas/${storeId}`);
  revalidatePath("/admin/lojas");
  return {
    status: "success",
    message:
      parsed.value.status === "suspended"
        ? "Loja suspensa. Ela saiu do ar; nada foi apagado."
        : "Loja reativada e de volta ao ar.",
    nonce: Date.now(),
  };
}
