// De hora em hora: avisa pedidos que expiram nas próximas 24 h e expira os pendentes há 7 dias (§5.2).

import { expireDueOrders, warnExpiringOrders } from "@capaki/orders";
import { defineJob } from "../define";

export const expireOrdersJob = defineJob({
  name: "cron.expire-orders",
  cron: "0 * * * *",
  async handler() {
    const now = new Date();
    const warned = await warnExpiringOrders(now);
    const expired = await expireDueOrders(now);
    if (warned || expired)
      console.log(`[expire] ${warned} avisos, ${expired} pedidos expirados`);
  },
});
