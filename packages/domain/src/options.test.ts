import { describe, expect, it } from "vitest";
import {
  checkHiddenOptions,
  isNoOption,
  isOptionalGroupKind,
  modelOptions,
  NO_OPTION,
  noOptionLabel,
  previewOptionId,
} from "./options";

describe("grupos opcionais", () => {
  it("só envelope, marca-página e elástico podem ficar sem", () => {
    expect(isOptionalGroupKind("envelope")).toBe(true);
    expect(isOptionalGroupKind("bookmark")).toBe(true);
    expect(isOptionalGroupKind("elastic")).toBe(true);
    for (const k of ["wire", "back_cover", "interior", "info"])
      expect(isOptionalGroupKind(k)).toBe(false);
  });

  it("isNoOption exige o valor 'sem' num grupo opcional", () => {
    expect(isNoOption("elastic", NO_OPTION)).toBe(true);
    expect(isNoOption("elastic", "abc")).toBe(false);
    expect(isNoOption("elastic", undefined)).toBe(false);
    expect(isNoOption("wire", NO_OPTION)).toBe(false);
    expect(isNoOption("interior", NO_OPTION)).toBe(false);
  });

  it("rótulo 'Sem ...' de cada acessório", () => {
    expect(noOptionLabel("elastic")).toBe("Sem elástico");
    expect(noOptionLabel("bookmark")).toBe("Sem marca-página");
    expect(noOptionLabel("envelope")).toBe("Sem envelope canguru");
  });
});

describe("opções liberadas num modelo pronto", () => {
  const groups = [
    {
      id: "g-wire",
      name: "Arame",
      kind: "wire",
      options: [{ id: "w1" }, { id: "w2" }],
    },
    {
      id: "g-elastic",
      name: "Elástico",
      kind: "elastic",
      options: [{ id: "e1" }, { id: "e2" }],
    },
  ];

  it("modelOptions tira só as escondidas e mantém a ordem", () => {
    const opts = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(modelOptions(opts, [])).toEqual(opts);
    expect(modelOptions(opts, ["b"])).toEqual([{ id: "a" }, { id: "c" }]);
  });

  it("sem nada escondido, tudo liberado", () => {
    expect(checkHiddenOptions(groups, [])).toEqual({
      ok: true,
      hiddenOptionIds: [],
    });
  });

  it("descarta ids que não são do produto", () => {
    expect(checkHiddenOptions(groups, ["e1", "outro"])).toEqual({
      ok: true,
      hiddenOptionIds: ["e1"],
    });
  });

  it("acessório pode ficar sem nenhuma opção", () => {
    expect(checkHiddenOptions(groups, ["e1", "e2"])).toEqual({
      ok: true,
      hiddenOptionIds: ["e1", "e2"],
    });
  });

  it("grupo obrigatório fica com pelo menos uma", () => {
    const r = checkHiddenOptions(groups, ["w1", "w2"]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Arame");
  });

  it("a escolha do modelo (arame) não pode ser escondida", () => {
    const r = checkHiddenOptions(groups, ["w2"], { "g-wire": "w2" });
    expect(r.ok).toBe(false);
    expect(checkHiddenOptions(groups, ["w1"], { "g-wire": "w2" })).toEqual({
      ok: true,
      hiddenOptionIds: ["w1"],
    });
  });
});

describe("previewOptionId", () => {
  const g = {
    defaultOptionId: "b",
    options: [{ id: "a" }, { id: "b" }, { id: "c" }],
  };

  it("escolha do modelo, senão padrão do produto, senão a primeira", () => {
    expect(previewOptionId(g, "c")).toBe("c");
    expect(previewOptionId(g, undefined)).toBe("b");
    expect(previewOptionId({ ...g, defaultOptionId: null }, undefined)).toBe(
      "a",
    );
  });

  it("só entre as opções que o modelo deixou marcadas", () => {
    expect(previewOptionId(g, undefined, ["b"])).toBe("a");
    expect(previewOptionId(g, "c", ["c"])).toBe("b");
  });

  it("modelo sem nenhuma opção marcada: nada na prévia", () => {
    expect(previewOptionId(g, undefined, ["a", "b", "c"])).toBeUndefined();
  });
});
