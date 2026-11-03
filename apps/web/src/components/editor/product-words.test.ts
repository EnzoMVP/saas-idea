import { describe, expect, it } from "vitest";
import { productWords } from "./product-words";

describe("productWords", () => {
  it("usa o tipo do produto no botão do 3D e nas guias", () => {
    expect(productWords("agenda")).toEqual({
      open: "Abrir agenda",
      ofThe: "da agenda",
    });
    expect(productWords("caderno")).toEqual({
      open: "Abrir caderno",
      ofThe: "do caderno",
    });
    expect(productWords("planner")).toEqual({
      open: "Abrir planner",
      ofThe: "do planner",
    });
  });
  it("tipo desconhecido ou outro fala em produto", () => {
    expect(productWords("outro")).toEqual({
      open: "Abrir",
      ofThe: "do produto",
    });
    expect(productWords(undefined).ofThe).toBe("do produto");
  });
});
