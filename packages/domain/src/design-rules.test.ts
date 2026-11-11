import { describe, expect, it } from "vitest";
import {
  checkReadyTexts,
  DEFAULT_DESIGN_RULES,
  fixedOptionId,
  lockedTextIds,
  normalizeDesignRules,
  type RuleTextBox,
} from "./design-rules";

const box = (id: string, over: Partial<RuleTextBox> = {}): RuleTextBox => ({
  id,
  text: "Seu nome",
  fontId: "platform:pacifico",
  colorHex: "#222222",
  fontSize: 12,
  x: 20,
  y: 40,
  width: 100,
  align: "center",
  ...over,
});

describe("normalizeDesignRules", () => {
  it("vazio ou inválido vira o padrão totalmente personalizável", () => {
    expect(normalizeDesignRules(undefined)).toEqual(DEFAULT_DESIGN_RULES);
    expect(normalizeDesignRules(null)).toEqual(DEFAULT_DESIGN_RULES);
    expect(normalizeDesignRules({})).toEqual(DEFAULT_DESIGN_RULES);
    expect(
      normalizeDesignRules({
        texts: "tudo",
        coverAdjust: "sim",
        fixedGroupIds: 3,
      }),
    ).toEqual(DEFAULT_DESIGN_RULES);
  });

  it("mantém valores válidos e tira ids repetidos ou vazios", () => {
    expect(
      normalizeDesignRules({
        texts: "words",
        coverAdjust: false,
        fixedGroupIds: ["a", "a", "", 4, "b"],
      }),
    ).toEqual({
      texts: "words",
      coverAdjust: false,
      fixedGroupIds: ["a", "b"],
    });
  });
});

describe("lockedTextIds", () => {
  it("junta as travas do modelo e as do produto (mesmo id)", () => {
    const product = [box("a", { locked: true }), box("b")];
    const design = [box("a"), box("b"), box("c", { locked: true })];
    expect(lockedTextIds(design, product)).toEqual(new Set(["a", "c"]));
  });

  it("o modelo não destrava o que o produto travou", () => {
    const product = [box("a", { locked: true })];
    expect(lockedTextIds([box("a", { locked: false })], product)).toEqual(
      new Set(["a"]),
    );
  });

  it("trava do produto numa caixa que o modelo não tem não conta", () => {
    expect(lockedTextIds([box("x")], [box("a", { locked: true })])).toEqual(
      new Set(),
    );
  });
});

describe("fixedOptionId", () => {
  const options = [{ id: "o1" }, { id: "o2" }];
  it("usa o padrão da vendedora", () => {
    expect(fixedOptionId({ defaultOptionId: "o2", options })).toBe("o2");
  });
  it("sem padrão (ou padrão desativado), a primeira opção", () => {
    expect(fixedOptionId({ defaultOptionId: null, options })).toBe("o1");
    expect(fixedOptionId({ defaultOptionId: "sumiu", options })).toBe("o1");
  });
  it("a escolha do modelo vem antes do padrão do produto (se ainda existir)", () => {
    expect(fixedOptionId({ defaultOptionId: "o2", options }, "o1")).toBe("o1");
    expect(fixedOptionId({ defaultOptionId: "o2", options }, "sumiu")).toBe(
      "o2",
    );
  });
  it("grupo vazio não tem opção", () => {
    expect(fixedOptionId({ defaultOptionId: null, options: [] })).toBe(
      undefined,
    );
  });
});

describe("checkReadyTexts", () => {
  const year = box("b", { text: "2027", locked: true });
  const expected = [box("a"), year];
  const none = new Set<string>();
  const lockB = new Set(["b"]);

  it("livre: a cliente muda tudo, adiciona e apaga", () => {
    const actual = [
      box("a", { text: "Ana", fontId: "outra", x: 1, fontSize: 30 }),
      box("n", { text: "novo" }),
    ];
    expect(checkReadyTexts({ texts: "free" }, expected, actual, none)).toBe(
      null,
    );
  });

  it("livre com caixa fixa: a fixa tem que ficar igual", () => {
    const ok = [box("a", { text: "Ana" }), box("b", { text: "2027", y: 60 })];
    expect(checkReadyTexts({ texts: "free" }, expected, ok, lockB)).toBe(null);
    const changed = [box("a"), box("b", { text: "2028" })];
    expect(
      checkReadyTexts({ texts: "free" }, expected, changed, lockB),
    ).toMatch(/fixo/);
    const removed = [box("a")];
    expect(
      checkReadyTexts({ texts: "free" }, expected, removed, lockB),
    ).toMatch(/fixo/);
    const restyled = [box("a"), box("b", { text: "2027", colorHex: "#fff" })];
    expect(
      checkReadyTexts({ texts: "free" }, expected, restyled, lockB),
    ).toMatch(/fixo/);
  });

  it("só palavras: troca o texto, mantém caixas e aparência", () => {
    const ok = [box("a", { text: "Ana Clara" }), box("b", { text: "2027" })];
    expect(checkReadyTexts({ texts: "words" }, expected, ok, none)).toBe(null);
  });

  it("só palavras: recusa caixa nova, apagada ou com outra fonte/cor/tamanho", () => {
    const words = { texts: "words" } as const;
    expect(
      checkReadyTexts(words, expected, [...expected, box("n")], none),
    ).toMatch(/só as palavras/);
    expect(checkReadyTexts(words, expected, [box("a")], none)).toMatch(
      /só as palavras/,
    );
    for (const over of [
      { fontId: "x" },
      { colorHex: "#000000" },
      { fontSize: 14 },
      { width: 80 },
      { align: "left" },
      { plate: { enabled: true, colorHex: "#fff", opacity: 1 } },
      { gradient: { toHex: "#8e44ad", direction: "horizontal" } },
    ])
      expect(
        checkReadyTexts(words, expected, [box("a", over), year], none),
      ).toMatch(/só as palavras/);
  });

  it("aceita a diferença de arredondamento ao trocar de tamanho", () => {
    const actual = [
      box("a", { fontSize: 12.3, width: 100.4 }),
      box("b", { text: "2027", fontSize: 11.8 }),
    ];
    expect(checkReadyTexts({ texts: "words" }, expected, actual, lockB)).toBe(
      null,
    );
    expect(
      checkReadyTexts(
        { texts: "words" },
        expected,
        [box("a", { fontSize: 12.6 }), year],
        none,
      ),
    ).not.toBe(null);
  });

  it("degradê: igual passa; outra cor final, outra direção ou sem degradê não", () => {
    const g = { toHex: "#8e44ad", direction: "vertical" };
    const model = [box("a", { gradient: g }), year];
    const words = { texts: "words" } as const;
    expect(
      checkReadyTexts(
        words,
        model,
        [box("a", { text: "Bia", gradient: { ...g, toHex: "#8E44AD" } }), year],
        none,
      ),
    ).toBe(null);
    for (const gradient of [
      { ...g, toHex: "#000000" },
      { ...g, direction: "diagonal" },
      undefined,
    ])
      expect(
        checkReadyTexts(words, model, [box("a", { gradient }), year], none),
      ).toMatch(/só as palavras/);
    // Texto fixo com degradê: a cliente não tira.
    const fixed = [box("a"), box("b", { text: "2027", gradient: g })];
    expect(
      checkReadyTexts({ texts: "free" }, fixed, [box("a"), year], lockB),
    ).toMatch(/fixo/);
  });

  it("cor em maiúsculas é a mesma cor; tarja desligada é igual a sem tarja", () => {
    const actual = [
      box("a", {
        colorHex: "#222222".toUpperCase(),
        plate: { enabled: false, colorHex: "#fff", opacity: 1 },
      }),
      year,
    ];
    expect(checkReadyTexts({ texts: "words" }, expected, actual, none)).toBe(
      null,
    );
  });
});
