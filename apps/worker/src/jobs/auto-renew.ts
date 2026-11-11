// A cada 15 min: plano mensal (§5.5) — avisa 3 dias antes do vencimento, cobra no vencimento (se o plano
// continua ativo e o aviso saiu há ≥ 24 h) e concilia cobranças sem resposta.

import { runAutoRenewSweep } from "@capaki/orders";
import { defineJob } from "../define";

export const autoRenewJob = defineJob({
  name: "cron.auto-renew",
  cron: "*/15 * * * *",
  async handler() {
    const r = await runAutoRenewSweep(new Date());
    if (r.notified || r.skipped || r.charged || r.reconciled)
      console.log(
        `[plano] ${r.notified} avisos, ${r.skipped} canceladas, ${r.charged} mensalidades, ${r.reconciled} conciliadas`,
      );
  },
});
