import { describe, expect, it } from "vitest";
import {
  baseName,
  classifyZipEntry,
  contentTypeFromName,
  extForContentType,
  formatBytes,
  MAX_ART_BYTES,
} from "./upload-rules";

describe("classifyZipEntry", () => {
  it("aceita PNG, JPG e PDF em qualquer pasta", () => {
    expect(classifyZipEntry("capas/ursinho.PNG", 10)).toEqual({
      kind: "art",
      contentType: "image/png",
      fileName: "ursinho.PNG",
    });
    expect(classifyZipEntry("a/b/flor.jpeg", 10)).toMatchObject({
      kind: "art",
      contentType: "image/jpeg",
    });
    expect(classifyZipEntry("kit.pdf", 10)).toMatchObject({
      kind: "art",
      contentType: "application/pdf",
    });
  });

  it("ignora lixo do sistema e pastas", () => {
    for (const p of [
      "__MACOSX/capas/._ursinho.png",
      "capas/.DS_Store",
      "Thumbs.db",
      "desktop.ini",
    ])
      expect(classifyZipEntry(p, 10)).toEqual({ kind: "ignore" });
    expect(classifyZipEntry("capas/", 0, true)).toEqual({ kind: "ignore" });
  });

  it("lista no relatório o que não dá para usar", () => {
    expect(classifyZipEntry("leia-me.txt", 10)).toMatchObject({
      kind: "skip",
      fileName: "leia-me.txt",
    });
    expect(classifyZipEntry("foto.heic", 10)).toMatchObject({ kind: "skip" });
    expect(classifyZipEntry("vazia.png", 0)).toMatchObject({
      kind: "skip",
      reason: "Arquivo vazio",
    });
    expect(classifyZipEntry("gigante.png", MAX_ART_BYTES + 1)).toMatchObject({
      kind: "skip",
      reason: "Maior que 80 MB",
    });
  });
});

describe("tipos e nomes", () => {
  it("deduz tipo e extensão", () => {
    expect(contentTypeFromName("IMG_0001.HEIC")).toBe("image/heic");
    expect(contentTypeFromName("sem-extensao")).toBeNull();
    expect(extForContentType("image/jpeg")).toBe("jpg");
    expect(extForContentType("image/heif")).toBe("heic");
    expect(baseName("a\\b\\c.png")).toBe("c.png");
  });

  it("formata tamanhos em pt-BR", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(12.44 * 1024 * 1024)).toBe("12,4 MB");
  });
});
