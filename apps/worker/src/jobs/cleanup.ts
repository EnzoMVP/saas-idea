// Diário (madrugada): imagens de rascunho abandonadas há 7 dias e redirecionamentos de slug vencidos (§6.3, §7).

import { cleanupExpired } from "@capaki/orders";
import { defineJob } from "../define";

export const cleanupJob = defineJob({
  name: "cron.cleanup",
  cron: "30 3 * * *",
  async handler() {
    const res = await cleanupExpired(new Date());
    console.log(
      `[cleanup] ${res.uploads} imagens de rascunho, ${res.redirects} redirecionamentos de slug`,
    );
  },
});
