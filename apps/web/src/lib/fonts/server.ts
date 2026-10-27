// Consultas de fontes (só servidor). Fontes da plataforma: store_id null (o RLS de `fonts` as deixa visíveis
// a toda loja). Fontes da loja: privadas, servidas só no escopo da loja dona.
import "server-only";
import { getSystemDb, schema, withStore } from "@capaki/db";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import type { FontOption } from "@/components/editor/contract";
import { fontFileUrl, parseFontId, platformFontId } from "./ids";

type FontRow = typeof schema.fonts.$inferSelect;

/** Id público de uma linha de `fonts`. */
export function publicFontId(row: Pick<FontRow, "storeId" | "slug" | "id">) {
  return row.storeId === null && row.slug ? platformFontId(row.slug) : row.id;
}

function toOption(row: FontRow, storeId: string, hidden: boolean): FontOption {
  const id = publicFontId(row);
  return {
    id,
    family: row.family,
    category: row.category,
    url: fontFileUrl(id, {
      storeId,
      version: row.createdAt.getTime().toString(36),
    }),
    ...(hidden ? { hidden: true } : {}),
  };
}

/** Linhas visíveis pela loja (plataforma + próprias), já ordenadas: plataforma primeiro. */
async function fontRowsForStore(
  storeId: string,
): Promise<{ rows: FontRow[]; hiddenPlatform: Set<string> }> {
  return withStore(storeId, async (tx) => {
    const [store] = await tx
      .select({ hidden: schema.stores.hiddenPlatformFontIds })
      .from(schema.stores)
      .where(eq(schema.stores.id, storeId));
    const rows = await tx
      .select()
      .from(schema.fonts)
      .where(
        or(isNull(schema.fonts.storeId), eq(schema.fonts.storeId, storeId)),
      )
      .orderBy(
        asc(schema.fonts.storeId),
        asc(schema.fonts.position),
        asc(schema.fonts.createdAt),
      );
    const platform = rows.filter((r) => r.storeId === null);
    const own = rows.filter((r) => r.storeId !== null);
    return {
      rows: [...platform, ...own],
      hiddenPlatform: new Set(store?.hidden ?? []),
    };
  });
}

function isHidden(row: FontRow, hiddenPlatform: Set<string>): boolean {
  return row.archivedAt !== null || hiddenPlatform.has(row.id);
}

/**
 * Fontes do editor da loja: plataforma (menos as ocultadas pela vendedora) + as da própria loja.
 * `alsoInclude`: fontIds usados pelo design aberto — entram mesmo ocultos (marcados `hidden`), para
 * que pedidos e modelos antigos continuem desenhando com a fonte certa.
 */
export async function listFontsForStore(
  storeId: string,
  alsoInclude: Iterable<string> = [],
): Promise<FontOption[]> {
  const { rows, hiddenPlatform } = await fontRowsForStore(storeId);
  const wanted = new Set(alsoInclude);
  const out: FontOption[] = [];
  for (const row of rows) {
    const hidden = isHidden(row, hiddenPlatform);
    if (hidden && !wanted.has(publicFontId(row))) continue;
    out.push(toOption(row, storeId, hidden));
  }
  return out;
}

export interface PanelFont {
  /** id da linha (uuid) — usado nas ações do painel. */
  rowId: string;
  option: FontOption;
  source: FontRow["source"];
  hidden: boolean;
}

/** Fontes para a tela /painel/loja/fontes. */
export async function listFontsForPanel(storeId: string): Promise<{
  platform: PanelFont[];
  own: PanelFont[];
}> {
  const { rows, hiddenPlatform } = await fontRowsForStore(storeId);
  const platform: PanelFont[] = [];
  const own: PanelFont[] = [];
  for (const row of rows) {
    if (row.storeId === null && row.archivedAt === null) {
      const hidden = hiddenPlatform.has(row.id);
      platform.push({
        rowId: row.id,
        option: toOption(row, storeId, false),
        source: row.source,
        hidden,
      });
    } else if (row.storeId !== null && row.archivedAt === null) {
      own.push({
        rowId: row.id,
        option: toOption(row, storeId, false),
        source: row.source,
        hidden: false,
      });
    }
  }
  return { platform, own };
}

export interface FontFileRef {
  fileKey: string;
  contentType: string;
}

function contentTypeFor(fileKey: string): string {
  if (fileKey.endsWith(".otf")) return "font/otf";
  if (fileKey.endsWith(".woff2")) return "font/woff2";
  return "font/ttf";
}

/**
 * Localiza o arquivo de uma fonte pelo id público. Fontes da loja exigem `storeId` da loja dona
 * (o RLS garante o escopo). Fontes ocultas/arquivadas continuam servidas (pedidos antigos).
 */
export async function resolveFontFile(
  fontId: string,
  storeId: string | null,
): Promise<FontFileRef | null> {
  const parsed = parseFontId(fontId);
  if (!parsed) return null;
  let row: Pick<FontRow, "fileKey"> | undefined;
  if (parsed.kind === "platform") {
    [row] = await getSystemDb()
      .select({ fileKey: schema.fonts.fileKey })
      .from(schema.fonts)
      .where(
        and(isNull(schema.fonts.storeId), eq(schema.fonts.slug, parsed.slug)),
      );
  } else {
    if (!storeId) return null;
    [row] = await withStore(storeId, (tx) =>
      tx
        .select({ fileKey: schema.fonts.fileKey })
        .from(schema.fonts)
        .where(
          and(
            eq(schema.fonts.id, parsed.id),
            eq(schema.fonts.storeId, storeId),
          ),
        ),
    );
  }
  return row
    ? { fileKey: row.fileKey, contentType: contentTypeFor(row.fileKey) }
    : null;
}
