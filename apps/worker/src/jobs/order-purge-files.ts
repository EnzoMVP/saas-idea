// Apaga imagens da cliente e PDFs de um pedido entregue/recusado/expirado (§7). Mantém registro e miniatura.

import { purgeOrderFiles } from "@capaki/orders";
import { defineJob } from "../define";

export const orderPurgeFilesJob = defineJob({
  name: "order.purge-files",
  async handler({ storeId, orderId }) {
    const res = await purgeOrderFiles(storeId, orderId);
    console.log(
      `[purge] pedido ${orderId}: ${res.uploads} imagens da cliente, ${res.objects} arquivos`,
    );
  },
});
