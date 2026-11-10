"use server";
// Cupons de criadoras (§5.4.2): cadastrar e ligar/desligar.
import { isValidCouponCode, normalizeCouponCode } from "@capaki/domain";
import { revalidatePath } from "next/cache";
import { createCoupon, setCouponActive } from "@/lib/admin/coupons";
import { assertAdmin } from "@/lib/admin/guard";
import type { AdminFormState } from "../lojas/[id]/actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createCouponAction(
  _prev: AdminFormState,
  form: FormData,
): Promise<AdminFormState> {
  await assertAdmin();
  const code = normalizeCouponCode(String(form.get("code") ?? ""));
  const creatorName = String(form.get("creatorName") ?? "")
    .trim()
    .replace(/\s+/g, " ");
  const errors: Record<string, string> = {};
  if (!isValidCouponCode(code))
    errors.code = "Use de 3 a 20 letras e números, como MARI10.";
  if (creatorName.length < 2 || creatorName.length > 80)
    errors.creatorName = "Informe o nome da criadora.";
  if (Object.keys(errors).length > 0)
    return {
      status: "error",
      message: "Confira os campos destacados.",
      errors,
    };
  const r = await createCoupon({ code, creatorName });
  if (!r.ok) return { status: "error", errors: { code: r.error } };
  revalidatePath("/admin/cupons");
  return {
    status: "success",
    message: `Cupom ${code} criado para ${creatorName}.`,
    nonce: Date.now(),
  };
}

export async function setCouponActiveAction(form: FormData): Promise<void> {
  await assertAdmin();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  await setCouponActive(id, form.get("active") === "1");
  revalidatePath("/admin/cupons", "layout");
}
