// Push + e-mail para a vendedora (§6.9).

import { notifySeller } from "@capaki/orders/notify";
import { defineJob } from "../define";

export const notifySellerJob = defineJob({
  name: "notify.seller",
  concurrency: 2,
  async handler(data) {
    await notifySeller(data);
  },
});
