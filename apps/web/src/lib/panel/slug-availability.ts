// Disponibilidade do link: precisa ver TODAS as lojas, então usa a conexão de sistema (só leitura).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { and, eq, gt } from "drizzle-orm";
import { SLUG_PROBLEM_MESSAGES, validateSlug } from "./slug";

export type SlugCheck =
  | { available: true }
  | { available: false; message: string };

export async function checkSlug(
  slug: string,
  ownStoreId: string | null,
): Promise<SlugCheck> {
  const problem = validateSlug(slug);
  if (problem)
    return { available: false, message: SLUG_PROBLEM_MESSAGES[problem] };
  const db = getSystemDb();
  const [store] = await db
    .select({ id: schema.stores.id })
    .from(schema.stores)
    .where(eq(schema.stores.slug, slug));
  if (store && store.id !== ownStoreId)
    return { available: false, message: "Este link já está em uso." };
  const [redirect] = await db
    .select({ storeId: schema.storeSlugRedirects.storeId })
    .from(schema.storeSlugRedirects)
    .where(
      and(
        eq(schema.storeSlugRedirects.oldSlug, slug),
        gt(schema.storeSlugRedirects.expiresAt, new Date()),
      ),
    );
  if (redirect && redirect.storeId !== ownStoreId)
    return { available: false, message: "Este link já está em uso." };
  return { available: true };
}
