import { describe, expect, it } from "vitest";
import { summarizeMaterials } from "./materials-summary";

describe("summarizeMaterials", () => {
  it("plural com contagem, singular com o nome, na ordem dos grupos", () => {
    expect(
      summarizeMaterials([
        { name: "Arame", kind: "wire", optionNames: ["Dourado", "Rosa"] },
        { name: "Elástico", kind: "elastic", optionNames: ["Preto"] },
        { name: "Miolo", kind: "interior", optionNames: [] },
        {
          name: "Calendário",
          kind: "info",
          optionNames: ["2027", "2028", "Sem"],
        },
        { name: "Envelope", kind: "envelope", optionNames: ["A", "B", "C"] },
      ]).map((m) => m.label),
    ).toEqual([
      "2 cores de arame",
      "Elástico Preto",
      "Calendário: 3 opções",
      "3 envelopes canguru",
    ]);
  });

  it("grupo informativo com uma opção mostra a opção", () => {
    expect(
      summarizeMaterials([
        { name: "Página", kind: "info", optionNames: ["Pautada"] },
      ])[0]?.label,
    ).toBe("Página: Pautada");
  });
});
