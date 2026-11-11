// A cada 30 min: confere as assinaturas com o Mercado Pago (§5.5) — webhook perdido, criação sem
// resposta, valor mensal a atualizar depois de um upgrade. Quem cobra todo mês é o Mercado Pago.

import { reconcileSubscriptions } from "@capaki/orders";
import { defineJob } from "../define";

export const subscriptionsJob = defineJob({
  name: "cron.subscriptions",
  cron: "*/30 * * * *",
  async handler() {
    const r = await reconcileSubscriptions(new Date());
    if (r.checked || r.charges || r.amountSynced)
      console.log(
        `[assinaturas] ${r.checked} conferidas, ${r.charges} cobranças aplicadas, ${r.amountSynced} valores atualizados`,
      );
  },
});
