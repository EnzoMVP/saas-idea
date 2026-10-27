// Diário (madrugada): apaga de vez as contas encerradas há 30 dias ou mais (arquivos da loja no
// armazenamento, a loja no banco com cascata e a usuária) e os registros fiscais de compra com mais
// de 5 anos (§7).

import { deleteClosedStores } from "@capaki/orders";
import { defineJob } from "../define";

export const deleteClosedStoresJob = defineJob({
  name: "cron.delete-closed-stores",
  cron: "50 3 * * *",
  async handler() {
    const res = await deleteClosedStores(new Date());
    if (res.stores.length || res.purgedPaymentRecords) {
      const objects = res.stores.reduce((s, d) => s + d.objects, 0);
      console.log(
        `[contas] ${res.stores.length} lojas apagadas (${objects} arquivos), ${res.purgedPaymentRecords} registros fiscais vencidos`,
      );
    }
  },
});
