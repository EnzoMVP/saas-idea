// Fontes padrão da plataforma: baixa os TTF do Google Fonts, confere os glifos PT-BR, envia ao
// armazenamento (`platform/fonts/<slug>.ttf`) e grava/atualiza as linhas em `fonts` (store_id null).
// Uso: pnpm db:seed-fonts            (idempotente; reaproveita arquivos já enviados)
//      pnpm db:seed-fonts --force    (baixa tudo de novo)
//      pnpm db:seed-fonts --check    (só baixa e confere glifos; não grava nada)
import { checkFontGlyphs, loadFont } from "@capaki/print-engine";
import {
  ensureBucket,
  getObjectBytes,
  keys,
  objectExists,
  putObject,
} from "@capaki/storage";
import { and, eq, isNull } from "drizzle-orm";
import { getSystemDb } from "./client";
import { fetchGoogleFontTtf, PLATFORM_FONTS } from "./platform-fonts";
import { fonts } from "./schema";

const force = process.argv.includes("--force");
const checkOnly = process.argv.includes("--check");

const db = getSystemDb();
if (!checkOnly) await ensureBucket();

const failures: string[] = [];
for (const [position, def] of PLATFORM_FONTS.entries()) {
  const fileKey = keys.font(null, def.slug, "ttf");
  try {
    const cached = !force && !checkOnly && (await objectExists(fileKey));
    const bytes = cached
      ? await getObjectBytes(fileKey)
      : await fetchGoogleFontTtf(def.family, def.weight);
    const font = loadFont(bytes);
    const missing = checkFontGlyphs(font);
    if (missing.length > 0) {
      failures.push(`${def.family}: faltam ${missing.join(" ")}`);
      continue;
    }
    if (checkOnly) {
      console.log(
        `ok  ${def.family} (${Math.round(bytes.byteLength / 1024)} KB)`,
      );
      continue;
    }
    if (!cached) await putObject(fileKey, bytes, "font/ttf");

    const values = {
      slug: def.slug,
      family: def.family,
      category: def.category,
      source: "platform" as const,
      fileKey,
      licenseConfirmed: true,
      position,
    };
    const [existing] = await db
      .select({ id: fonts.id })
      .from(fonts)
      .where(and(isNull(fonts.storeId), eq(fonts.slug, def.slug)));
    if (existing)
      await db
        .update(fonts)
        .set({ ...values, archivedAt: null })
        .where(eq(fonts.id, existing.id));
    else await db.insert(fonts).values({ ...values, storeId: null });
    console.log(`${cached ? "=" : "+"}  ${def.family}`);
  } catch (err) {
    failures.push(`${def.family}: ${(err as Error).message}`);
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} fonte(s) com problema:`);
  for (const line of failures) console.error(`  - ${line}`);
  process.exit(1);
}
console.log(`\n${PLATFORM_FONTS.length} fontes da plataforma prontas`);
process.exit(0);
