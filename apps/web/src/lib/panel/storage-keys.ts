import "server-only";
import { keys } from "@capaki/storage";

/** Confere que uma chave enviada pelo navegador é da loja e do tipo esperado (nunca confie no cliente). */
export function isStoreImageKey(
  storeId: string,
  key: string,
  kind:
    | "avatar"
    | "banner"
    | "product"
    | "optionPhoto"
    | "optionSpread"
    | "optionPattern"
    | "material",
  id?: string,
): boolean {
  if (key.includes("..")) return false;
  const prefix = keys.storePrefix(storeId);
  const ext = "(webp|jpg|png)";
  const patterns: Record<typeof kind, RegExp> = {
    avatar: new RegExp(`^${prefix}/profile/avatar\\.${ext}$`),
    banner: new RegExp(`^${prefix}/profile/banner\\.${ext}$`),
    product: new RegExp(`^${prefix}/products/${id}\\.${ext}$`),
    optionPhoto: new RegExp(`^${prefix}/options/${id}/photo\\.${ext}$`),
    optionSpread: new RegExp(`^${prefix}/options/${id}/spread\\.${ext}$`),
    optionPattern: new RegExp(`^${prefix}/options/${id}/pattern\\.${ext}$`),
    material: new RegExp(
      `^${prefix}/materials/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.${ext}$`,
    ),
  };
  return patterns[kind].test(key);
}
