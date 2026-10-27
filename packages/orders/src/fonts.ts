// Resolução de `TextBox.fontId` → arquivo da fonte. Contrato do editor (FontOption.id):
// "platform:<slug>" para fontes da plataforma (slug da família, ex.: "great-vibes") e o uuid da
// linha `fonts` para fontes enviadas pela loja.

import { schema, type Tx } from "@capaki/db";
import { eq, isNull, or } from "drizzle-orm";

const { fonts } = schema;

export interface FontRef {
  /** Valor usado em TextBox.fontId. */
  fontId: string;
  rowId: string;
  family: string;
  fileKey: string;
}

/** "Great Vibes" → "great-vibes". */
export function fontSlug(family: string): string {
  return family
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Todas as fontes que a loja pode usar, por fontId (aceita também "platform:<uuid>" e o uuid puro). */
export async function loadStoreFonts(
  tx: Tx,
  storeId: string,
): Promise<Map<string, FontRef>> {
  const rows = await tx
    .select({
      id: fonts.id,
      storeId: fonts.storeId,
      family: fonts.family,
      fileKey: fonts.fileKey,
    })
    .from(fonts)
    .where(or(isNull(fonts.storeId), eq(fonts.storeId, storeId)));
  const map = new Map<string, FontRef>();
  for (const row of rows) {
    const base = { rowId: row.id, family: row.family, fileKey: row.fileKey };
    if (row.storeId === null) {
      for (const fontId of [
        `platform:${fontSlug(row.family)}`,
        `platform:${row.id}`,
      ])
        map.set(fontId, { ...base, fontId });
    }
    map.set(row.id, { ...base, fontId: row.id });
  }
  return map;
}
