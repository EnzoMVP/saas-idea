import { describe, expect, it } from "vitest";
import { cleanSearchQuery, normalizeSearchText, searchTokens } from "./search";

describe("normalizeSearchText", () => {
  it("tira acento, caixa e pontuação", () => {
    expect(normalizeSearchText("  Coração-Ursinho_02!  ")).toBe(
      "coracao ursinho 02",
    );
  });
});

describe("searchTokens", () => {
  it("separa termos e ignora vazio", () => {
    expect(searchTokens("Agenda Minimalista")).toEqual(["agend", "minimalist"]);
    expect(searchTokens("")).toEqual([]);
    expect(searchTokens(null)).toEqual([]);
    expect(searchTokens("  -  ")).toEqual([]);
  });

  it("plural, diminutivo e vogal final viram radical", () => {
    expect(searchTokens("agendas flores cadernos ursos")).toEqual([
      "agend",
      "flor",
      "cadern",
      "urs",
    ]);
    expect(searchTokens("ursinho florzinha gatinhos")).toEqual([
      "urs",
      "flor",
      "gat",
    ]);
    // palavras curtas ficam como estão
    expect(searchTokens("mes lua")).toEqual(["mes", "lua"]);
  });

  it("o radical acha as variações (urso ↔ Ursinhos)", () => {
    const [t] = searchTokens("urso");
    expect("ursinhos 01").toContain(t);
    const [f] = searchTokens("florzinha");
    expect("flores 02").toContain(f);
  });

  it("ignora termos de 1 letra, repetidos e excesso", () => {
    expect(searchTokens("a agenda e agenda")).toEqual(["agend"]);
    expect(
      searchTokens("um dois tres quatro cinco seis sete oito"),
    ).toHaveLength(6);
  });

  it("só produz [a-z0-9] (seguro para LIKE)", () => {
    for (const t of searchTokens("50% _off_ 100%"))
      expect(t).toMatch(/^[a-z0-9]+$/);
  });
});

describe("cleanSearchQuery", () => {
  it("devolve o texto aparado ou null", () => {
    expect(cleanSearchQuery("  minimalista ")).toBe("minimalista");
    expect(cleanSearchQuery(" a ")).toBeNull();
    expect(cleanSearchQuery(undefined)).toBeNull();
  });
});
