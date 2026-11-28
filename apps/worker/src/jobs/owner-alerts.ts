// A cada 10 min: e-mail para o dono da plataforma (ADMIN_EMAILS) quando alguém assina, cancela ou tem a
// cobrança recusada (spec §9). Cada evento sai uma vez só.

import { runOwnerAlerts } from "@capaki/orders";
import { defineJob } from "../define";

export const ownerAlertsJob = defineJob({
  name: "cron.owner-alerts",
  cron: "*/10 * * * *",
  async handler() {
    const res = await runOwnerAlerts({
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    });
    if (res.sent || res.failed)
      console.log(
        `[avisos ao dono] ${res.sent} enviados, ${res.failed} falharam`,
      );
  },
});
