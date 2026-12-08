import "server-only";
import { startTrialIfReady } from "@capaki/orders";

/** Começa o mês grátis do convite se a loja ficou pronta (§5.4.4). Falha aqui nunca derruba a ação da vendedora. */
export async function startTrialSafely(storeId: string): Promise<void> {
  try {
    await startTrialIfReady(storeId);
  } catch (err) {
    console.error("[mês grátis] falha ao começar", err);
  }
}
