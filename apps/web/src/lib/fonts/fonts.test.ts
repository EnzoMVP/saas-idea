import { readFileSync } from "node:fs";
import { PLATFORM_FONTS } from "@capaki/db/platform-fonts";
import { describe, expect, it } from "vitest";
import { fontFileUrl, parseFontId, platformFontId } from "./ids";
import {
  fontExtension,
  inspectFontBytes,
  missingGlyphsMessage,
} from "./validate";

const noto = new Uint8Array(
  readFileSync(
    new URL(
      "../../../../../packages/print-engine/assets/fonts/NotoSans-Regular.ttf",
      import.meta.url,
    ),
  ),
);

describe("ids de fonte", () => {
  it("plataforma e loja", () => {
    expect(parseFontId("platform:great-vibes")).toEqual({
      kind: "platform",
      slug: "great-vibes",
    });
    expect(parseFontId("6f1c1f2e-8c55-4a43-9a62-0b6f0c3c9b11")).toEqual({
      kind: "store",
      id: "6f1c1f2e-8c55-4a43-9a62-0b6f0c3c9b11",
    });
    expect(parseFontId("platform:../x")).toBeNull();
    expect(parseFontId("qualquer")).toBeNull();
  });

  it("URL: fontes da loja levam o escopo da loja", () => {
    expect(fontFileUrl("platform:poppins", { version: "a1" })).toBe(
      "/api/fonts/platform%3Apoppins?v=a1",
    );
    expect(
      fontFileUrl("6f1c1f2e-8c55-4a43-9a62-0b6f0c3c9b11", { storeId: "s1" }),
    ).toBe("/api/fonts/6f1c1f2e-8c55-4a43-9a62-0b6f0c3c9b11?loja=s1");
  });
});

describe("lista padrão da plataforma", () => {
  it("~40 fontes, slugs únicos e válidos, nas 5 categorias", () => {
    expect(PLATFORM_FONTS.length).toBeGreaterThanOrEqual(38);
    const slugs = new Set(PLATFORM_FONTS.map((f) => f.slug));
    expect(slugs.size).toBe(PLATFORM_FONTS.length);
    for (const f of PLATFORM_FONTS)
      expect(parseFontId(platformFontId(f.slug))).not.toBeNull();
    const categories = new Set(PLATFORM_FONTS.map((f) => f.category));
    expect([...categories].sort()).toEqual([
      "delicadas",
      "divertidas",
      "elegantes",
      "manuscritas",
      "modernas",
    ]);
    // Fontes já usadas pelo seed da loja demo.
    expect(slugs.has("great-vibes")).toBe(true);
    expect(slugs.has("poppins")).toBe(true);
  });
});

describe("validação de fonte enviada", () => {
  it("aceita uma fonte completa", () => {
    const r = inspectFontBytes(noto);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.family).toBe("Noto Sans");
  });

  it("recusa com a lista de caracteres que faltam", () => {
    const r = inspectFontBytes(noto, "aãç\u{1F600}");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.missing).toEqual(["\u{1F600}"]);
      expect(r.error).toContain("Faltam: \u{1F600}");
    }
  });

  it("recusa arquivo inválido ou vazio", () => {
    expect(inspectFontBytes(new Uint8Array([1, 2, 3, 4])).ok).toBe(false);
    expect(inspectFontBytes(new Uint8Array()).ok).toBe(false);
  });

  it("mensagem e extensões", () => {
    expect(missingGlyphsMessage(["ã", '"'])).toContain('ã aspas (")');
    expect(fontExtension("Minha Fonte.OTF")).toBe("otf");
    expect(fontExtension("fonte.woff")).toBeNull();
  });
});
