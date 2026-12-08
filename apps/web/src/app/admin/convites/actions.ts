"use server";
// Convites de mês grátis (§5.4.4): criar um por vendedora e cancelar os que ainda não começaram.
import { createTrialInvite, revokeTrialInvite } from "@capaki/orders";
import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/admin/guard";
import { APP_URL } from "@/lib/brand";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface InviteFormState {
  status: "idle" | "success" | "error";
  message?: string;
  error?: string;
  /** Link do convite recém-criado (para copiar ou mandar no WhatsApp). */
  link?: string;
  nonce?: number;
}

export async function createInviteAction(
  _prev: InviteFormState,
  form: FormData,
): Promise<InviteFormState> {
  const admin = await assertAdmin();
  const name = String(form.get("name") ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80)
    return {
      status: "error",
      error: "Escreva para quem é o convite (ex.: Mari, ateliê de BH).",
    };
  const { token } = await createTrialInvite({ name, createdBy: admin.userId });
  revalidatePath("/admin/convites");
  return {
    status: "success",
    message: `Convite para ${name} criado. Mande o link só para ela: vale uma conta.`,
    link: `${APP_URL}/convite/${token}`,
    nonce: Date.now(),
  };
}

export async function revokeInviteAction(form: FormData): Promise<void> {
  await assertAdmin();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  await revokeTrialInvite(id);
  revalidatePath("/admin/convites");
}
