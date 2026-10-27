// Modelos prontos: um por capa pronta × produto onde está disponível. Núcleo em @capaki/db/catalog
// (o worker usa o mesmo). Chame após criar/ativar/desativar produto e após mudar capas.
import "server-only";
import { withStore } from "@capaki/db";
import {
  type SyncDesignsResult,
  syncDesigns as syncDesignsCore,
} from "@capaki/db/catalog";

export type { SyncDesignsResult };

export function syncDesigns(storeId: string): Promise<SyncDesignsResult> {
  return withStore(storeId, (tx) => syncDesignsCore(tx, storeId));
}
