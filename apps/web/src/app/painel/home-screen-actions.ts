"use server";
// Painel na tela inicial (spec §6.1): registra que a vendedora adicionou o ícone (instalou pelo aviso,
// disse "Já adicionei" ou abriu o painel pelo ícone). Some o aviso do Início e conclui a etapa do tutorial.
import { schema, withStore } from "@capaki/db";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getSellerSession } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";

export async function markHomeScreenAction(): Promise<ActionResult> {
  const session = await getSellerSession();
  if (!session?.store) return fail("Sua sessão expirou. Entre de novo.");
  const storeId = session.store.id;
  const changed = await withStore(storeId, (tx) =>
    tx
      .update(schema.stores)
      .set({ homeScreenAt: new Date() })
      .where(
        and(eq(schema.stores.id, storeId), isNull(schema.stores.homeScreenAt)),
      )
      .returning({ id: schema.stores.id }),
  );
  if (changed.length > 0) revalidatePath("/painel", "layout");
  return { ok: true };
}
