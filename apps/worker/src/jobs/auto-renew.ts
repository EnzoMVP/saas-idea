// A cada 15 min: renovação automática de créditos (§5.5) — avisa quem chegou perto do fim, cobra
// quem foi avisada há 24 h (se ainda estiver ligada e com saldo baixo) e concilia cobranças sem resposta.

import { runAutoRenewSweep } from "@capaki/orders";
import { defineJob } from "../define";

export const autoRenewJob = defineJob({
  name: "cron.auto-renew",
  cron: "*/15 * * * *",
  async handler() {
    const r = await runAutoRenewSweep(new Date());
    if (r.notified || r.skipped || r.charged || r.reconciled)
      console.log(
        `[renovação] ${r.notified} avisos, ${r.skipped} canceladas, ${r.charged} cobranças, ${r.reconciled} conciliadas`,
      );
  },
});
