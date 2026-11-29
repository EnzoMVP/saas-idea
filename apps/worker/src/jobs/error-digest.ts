// A cada 10 min: um e-mail para o dono (ADMIN_EMAILS) com o resumo dos erros do site e do worker que ainda não
// foram avisados (spec §9). Também apaga os registros com mais de 30 dias.

import { runErrorDigest } from "@capaki/orders";
import { defineJob } from "../define";

export const errorDigestJob = defineJob({
  name: "cron.error-digest",
  cron: "*/10 * * * *",
  async handler() {
    const res = await runErrorDigest();
    if (res.sent)
      console.log(`[avisos de erro] resumo com ${res.sent} erro(s)`);
  },
});
