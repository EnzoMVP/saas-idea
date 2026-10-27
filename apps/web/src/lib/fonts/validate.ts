// Validação de arquivos de fonte enviados pela vendedora (ou baixados do Google Fonts):
// precisa abrir no fontkit (o mesmo do PDF) e ter os glifos PT-BR. Puro: roda no servidor e no navegador.

import {
  checkFontGlyphs,
  loadFont,
  type PrintFont,
  REQUIRED_GLYPHS,
} from "@capaki/print-engine";

export const MAX_FONT_BYTES = 10 * 1024 * 1024;
export const FONT_EXTENSIONS = ["ttf", "otf"] as const;
export type FontExtension = (typeof FONT_EXTENSIONS)[number];

export type FontInspection =
  | { ok: true; family: string; font: PrintFont }
  | { ok: false; error: string; missing?: string[] };

/** Extensão aceita a partir do nome do arquivo (ou null). */
export function fontExtension(fileName: string): FontExtension | null {
  const ext = fileName.toLowerCase().split(".").pop();
  return ext === "ttf" || ext === "otf" ? ext : null;
}

/** Descreve caracteres em PT-BR (espaços e aspas legíveis). */
function describeChar(c: string): string {
  if (c === '"') return 'aspas (")';
  if (c === "'") return "apóstrofo (')";
  return c;
}

/** Mensagem PT-BR listando os caracteres que faltam. */
export function missingGlyphsMessage(missing: string[]): string {
  const shown = missing.slice(0, 24).map(describeChar).join(" ");
  const more = missing.length > 24 ? ` e mais ${missing.length - 24}` : "";
  return `Esta fonte não tem todos os caracteres do português. Faltam: ${shown}${more}. Escolha outra fonte.`;
}

/** Abre a fonte e confere os glifos obrigatórios (`REQUIRED_GLYPHS`: acentos, cedilha, maiúsculas...). */
export function inspectFontBytes(
  bytes: Uint8Array | ArrayBuffer,
  chars: string = REQUIRED_GLYPHS,
): FontInspection {
  const size = bytes.byteLength;
  if (size === 0) return { ok: false, error: "O arquivo está vazio." };
  if (size > MAX_FONT_BYTES)
    return { ok: false, error: "Arquivo grande demais (máximo 10 MB)." };
  let font: PrintFont;
  try {
    font = loadFont(bytes);
  } catch {
    return {
      ok: false,
      error:
        "Não conseguimos abrir este arquivo. Envie uma fonte .ttf ou .otf válida.",
    };
  }
  const missing = checkFontGlyphs(font, chars);
  if (missing.length > 0)
    return { ok: false, error: missingGlyphsMessage(missing), missing };
  return { ok: true, family: font.familyName.trim() || "Fonte sem nome", font };
}
