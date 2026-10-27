"use server";
// Ações da tela de fontes da vendedora. O envio de arquivo .ttf/.otf é feito por POST /api/fonts
// (arquivos podem passar do limite de corpo das Server Actions).

import { getSystemDb, schema, withStore } from "@capaki/db";
import {
  fetchGoogleFontTtf,
  GoogleFontNotFoundError,
  normalizeGoogleFamily,
} from "@capaki/db/platform-fonts";
import { keys, putObject } from "@capaki/storage";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSeller } from "@/lib/auth/session";
import { isUuid } from "@/lib/fonts/ids";
import { inspectFontBytes } from "@/lib/fonts/validate";

const PATH = "/painel/loja/fontes";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

/** Mostra/oculta uma fonte da plataforma na loja. */
export async function setPlatformFontHidden(
  rowId: string,
  hidden: boolean,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (!isUuid(rowId)) return { ok: false, error: "Fonte inválida." };
  const [font] = await getSystemDb()
    .select({ id: schema.fonts.id })
    .from(schema.fonts)
    .where(and(eq(schema.fonts.id, rowId), isNull(schema.fonts.storeId)));
  if (!font) return { ok: false, error: "Fonte não encontrada." };
  await withStore(store.id, (tx) =>
    tx
      .update(schema.stores)
      .set({
        hiddenPlatformFontIds: hidden
          ? sql`array_append(array_remove(${schema.stores.hiddenPlatformFontIds}, ${rowId}::uuid), ${rowId}::uuid)`
          : sql`array_remove(${schema.stores.hiddenPlatformFontIds}, ${rowId}::uuid)`,
      })
      .where(eq(schema.stores.id, store.id)),
  );
  revalidatePath(PATH);
  return { ok: true, message: hidden ? "Fonte ocultada." : "Fonte visível." };
}

/** Adiciona uma fonte do Google Fonts pelo nome (baixa, confere os glifos e guarda na loja). */
export async function addGoogleFont(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const { store } = await requireSeller();
  const family = normalizeGoogleFamily(String(form.get("family") ?? ""));
  if (!family)
    return {
      ok: false,
      error:
        "Digite o nome da fonte como aparece no Google Fonts (ex.: Lobster).",
    };

  const existing = await withStore(store.id, (tx) =>
    tx
      .select({ id: schema.fonts.id, storeId: schema.fonts.storeId })
      .from(schema.fonts)
      .where(
        and(
          sql`lower(${schema.fonts.family}) = lower(${family})`,
          sql`${schema.fonts.archivedAt} IS NULL`,
        ),
      ),
  );
  if (existing.length > 0)
    return { ok: false, error: `A fonte “${family}” já está na lista.` };

  let bytes: Uint8Array;
  try {
    bytes = await fetchGoogleFontTtf(family);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof GoogleFontNotFoundError
          ? `Não encontramos “${family}” no Google Fonts. Confira o nome em fonts.google.com.`
          : "Não foi possível baixar a fonte agora. Tente de novo em instantes.",
    };
  }
  const inspection = inspectFontBytes(bytes);
  if (!inspection.ok) return { ok: false, error: inspection.error };

  const id = crypto.randomUUID();
  const fileKey = keys.font(store.id, id, "ttf");
  await putObject(fileKey, bytes, "font/ttf");
  await withStore(store.id, (tx) =>
    tx.insert(schema.fonts).values({
      id,
      storeId: store.id,
      family,
      source: "google",
      category: null,
      fileKey,
      // Google Fonts: licenças livres (OFL/Apache) para uso comercial.
      licenseConfirmed: true,
    }),
  );
  revalidatePath(PATH);
  return { ok: true, message: `“${family}” adicionada.` };
}

/**
 * Remove uma fonte da loja. Fica arquivada: some do editor, mas o arquivo continua disponível para
 * pedidos e modelos que já a usam.
 */
export async function archiveStoreFont(rowId: string): Promise<ActionResult> {
  const { store } = await requireSeller();
  if (!isUuid(rowId)) return { ok: false, error: "Fonte inválida." };
  await withStore(store.id, (tx) =>
    tx
      .update(schema.fonts)
      .set({ archivedAt: new Date() })
      .where(
        and(eq(schema.fonts.id, rowId), eq(schema.fonts.storeId, store.id)),
      ),
  );
  revalidatePath(PATH);
  return { ok: true, message: "Fonte removida." };
}
