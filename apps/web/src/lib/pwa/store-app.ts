// Painel na tela inicial (spec §6.1): o ícone e o nome do app são os da loja da vendedora.
// Nome e foto já são públicos (aparecem na loja), então manifest e ícone saem por id, sem sessão
// (o navegador busca o manifest sem cookies).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { eq } from "drizzle-orm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface StoreApp {
  id: string;
  name: string;
  avatarKey: string | null;
  updatedAt: Date;
}

export async function loadStoreApp(storeId: string): Promise<StoreApp | null> {
  if (!UUID.test(storeId)) return null;
  const [row] = await getSystemDb()
    .select({
      id: schema.stores.id,
      name: schema.stores.name,
      avatarKey: schema.stores.avatarKey,
      updatedAt: schema.stores.updatedAt,
    })
    .from(schema.stores)
    .where(eq(schema.stores.id, storeId));
  return row ?? null;
}

/** Versão para o cache: trocar a foto ou o nome muda as URLs. */
const version = (s: { updatedAt: Date }) => s.updatedAt.getTime().toString(36);

export const storeManifestUrl = (s: { id: string; updatedAt: Date }) =>
  `/pwa/loja/${s.id}/manifest?v=${version(s)}`;

export const storeIconUrl = (
  s: { id: string; updatedAt: Date },
  size: StoreIconSize,
  maskable = false,
) => `/pwa/loja/${s.id}/icone/${size}?v=${version(s)}${maskable ? "&m=1" : ""}`;

export const STORE_ICON_SIZES = [180, 192, 512] as const;
export type StoreIconSize = (typeof STORE_ICON_SIZES)[number];
