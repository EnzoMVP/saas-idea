// De hora em hora: mês grátis por convite (§5.4.4). Lembretes uma semana antes e no último dia, e o fim: sem
// assinatura, sai o que sobrou dos créditos do convite (a loja continua no ar; pedidos novos ficam em espera).

import { runTrials } from "@capaki/orders";
import { defineJob } from "../define";

export const trialsJob = defineJob({
  name: "cron.trials",
  cron: "7 * * * *",
  async handler() {
    const res = await runTrials({
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    });
    if (res.reminded || res.ended)
      console.log(
        `[mês grátis] ${res.reminded} lembretes, ${res.ended} encerrados`,
      );
  },
});
