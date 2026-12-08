"use server";
// Server Actions do tutorial guiado (spec §6.2.1): confirmar a etapa atual por clique, pular uma opcional,
// rever o tutorial (passeio opcional) e sair dele.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSellerSession } from "@/lib/auth/session";
import { type ActionResult, fail } from "@/lib/panel/action-result";
import { isTourStepId, type TourStatus } from "@/lib/panel/tour";
import { changeTour, restartTour } from "@/lib/panel/tour-server";
import { startTrialSafely } from "@/lib/trial/start";

async function run(
  action: "ack" | "skip" | "exit",
  step: string,
): Promise<ActionResult<{ status: TourStatus | null }>> {
  const session = await getSellerSession();
  if (!session?.store) return fail("Sua sessão expirou. Entre de novo.");
  if (!isTourStepId(step)) return fail("Etapa desconhecida.");
  const result = await changeTour(session.store.id, action, step);
  if (!result.ok) return fail(result.error);
  // Concluído: o layout volta a mostrar a faixa do primeiro uso; com convite, começa o mês grátis (§5.4.4).
  if (!result.status) {
    await startTrialSafely(session.store.id);
    revalidatePath("/painel", "layout");
  }
  return { ok: true, status: result.status };
}

export async function ackTourStepAction(step: string) {
  return run("ack", step);
}

export async function skipTourStepAction(step: string) {
  return run("skip", step);
}

export async function exitTourAction(step: string) {
  return run("exit", step);
}

/** "Rever tutorial": recomeça do Início, sem bloquear quem já concluiu (dá para sair). */
export async function restartTourAction(): Promise<void> {
  const session = await getSellerSession();
  if (!session?.store) redirect("/entrar");
  await restartTour(session.store.id);
  revalidatePath("/painel", "layout");
  redirect("/painel");
}
