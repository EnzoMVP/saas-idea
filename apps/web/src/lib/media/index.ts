// STUB — substituído pelo módulo de capas e upload (assets).
// A loja pública chama sempre `await mediaUrl(key)`, então a versão real pode ser síncrona ou assíncrona.
import "server-only";
import { signedGetUrl } from "@capaki/storage";

/** URL para o navegador exibir um arquivo do armazenamento (versões web/miniatura; nunca o original). */
export async function mediaUrl(key: string): Promise<string> {
  return signedGetUrl(key, 6 * 3600);
}
