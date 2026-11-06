"use server";
// Server Actions do tutorial guiado (spec §6.2.1): confirmar a etapa atual por clique ou pular uma opcional.
import { revalidatePath } from "next/cache";
import { getSellerSession } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";
import { isTourStepId, type TourStatus } from "@/lib/panel/tour";
import { changeTour } from "@/lib/panel/tour-server";

async function run(
  action: "ack" | "skip",
  step: string,
): Promise<ActionResult<{ status: TourStatus | null }>> {
  const session = await getSellerSession();
  if (!session?.store) return fail("Sua sessão expirou. Entre de novo.");
  if (!isTourStepId(step)) return fail("Etapa desconhecida.");
  const result = await changeTour(session.store.id, action, step);
  if (!result.ok) return fail(result.error);
  // Concluído: o layout volta a mostrar a faixa do primeiro uso.
  if (!result.status) revalidatePath("/painel", "layout");
  return { ok: true, status: result.status };
}

export async function ackTourStepAction(step: string) {
  return run("ack", step);
}

export async function skipTourStepAction(step: string) {
  return run("skip", step);
}
