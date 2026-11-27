// A cada 15 min: e-mails de reconquista para quem deixou e-mail e WhatsApp e não assinou (§5.4.3).
// 1 hora, 1 dia, 1 semana (15% no primeiro mês) e 2 semanas (a oferta de novo). Depois, nada.

import { runWinback } from "@capaki/orders";
import { defineJob } from "../define";

export const winbackJob = defineJob({
  name: "cron.winback",
  cron: "*/15 * * * *",
  async handler() {
    const res = await runWinback({
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    });
    if (res.sent || res.failed)
      console.log(
        `[reconquista] ${res.sent} e-mails enviados, ${res.failed} falharam`,
      );
  },
});
