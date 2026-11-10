import { describe, expect, it } from "vitest";
import {
  isOptionMaterial,
  materialGroup,
  type ProductGroupSnapshot,
  planMaterialForProduct,
} from "./material-plan";
import type { Material, WireSpec } from "./materials";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const base = {
  colors: [] as Material["colors"],
  size: null,
  wire: null,
  coverType: null,
  imageKey: null,
  imageUrl: null,
  interiorLayout: null,
  themeId: null,
};
const WIRE_O: WireSpec = {
  style: "wire_o",
  diameterMm: 25.4,
  pitchPerInch: 2,
};
const WIRE: Material = {
  ...base,
  id: id(1),
  kind: "wire",
  name: "Arame wire-o",
  wire: { ...WIRE_O, bindingZoneMm: 18 },
  colors: [
    { name: "Dourado", hex: "#c9a227" },
    { name: "Prata", hex: "#c0c0c0" },
  ],
};
const ELASTIC: Material = {
  ...base,
  id: id(2),
  kind: "elastic",
  name: "Elástico",
  colors: [
    { name: "Rosa", hex: "#f4b6c8" },
    { name: "Preto", hex: "#1f1f1f" },
    { name: "Branco", hex: "#ffffff" },
  ],
};
const PRINTED: Material = {
  ...base,
  id: id(3),
  kind: "envelope",
  name: "Envelope floral",
  imageKey: "stores/s/materials/m/art.webp",
  colors: [{ name: "Borda", hex: "#eeeeee" }],
};
const INTERIOR: Material = {
  ...base,
  id: id(4),
  kind: "interior",
  name: "Semanal",
  imageKey: "stores/s/materials/i/spread.webp",
  interiorLayout: "weekly",
};
const SIZE: Material = {
  ...base,
  id: id(5),
  kind: "size",
  name: "A5",
  size: { presetKey: "a5", trimWidth: 155, trimHeight: 215 },
};

describe("materialGroup", () => {
  it("material com cor entra com todas as cores", () => {
    const g = materialGroup(ELASTIC);
    expect(g?.kind).toBe("elastic");
    expect(g?.name).toBe("Elástico");
    expect(g?.options.map((o) => o.name)).toEqual(["Rosa", "Preto", "Branco"]);
    expect(g?.options[0]?.colorHex).toBe("#f4b6c8");
  });

  it("arame leva o desenho em cada cor", () => {
    const g = materialGroup(WIRE);
    expect(g?.options.every((o) => o.wire?.style === "wire_o")).toBe(true);
  });

  it("envelope estampado e miolo viram uma opção com a imagem", () => {
    expect(materialGroup(PRINTED)?.options).toEqual([
      expect.objectContaining({
        name: "Envelope floral",
        patternImageKey: PRINTED.imageKey,
      }),
    ]);
    expect(materialGroup(INTERIOR)).toMatchObject({
      name: "Miolo",
      kind: "interior",
      options: [
        {
          name: "Semanal",
          spreadImageKey: INTERIOR.imageKey,
          interiorLayout: "weekly",
        },
      ],
    });
  });

  it("tamanho e tipo de capa não viram opção", () => {
    expect(materialGroup(SIZE)).toBeNull();
    expect(isOptionMaterial(SIZE)).toBe(false);
    expect(isOptionMaterial(ELASTIC)).toBe(true);
  });
});

describe("planMaterialForProduct", () => {
  const wireGroup: ProductGroupSnapshot = {
    id: "g-wire",
    kind: "wire",
    options: [{ name: "Dourado", wire: WIRE_O }],
  };

  it("produto sem o tipo de material: grupo novo com tudo", () => {
    const plan = planMaterialForProduct(ELASTIC, [wireGroup]);
    expect(plan.kind).toBe("new");
    if (plan.kind === "new") expect(plan.group.options).toHaveLength(3);
  });

  it("produto que já tem o grupo: só as cores que faltam (sem diferenciar maiúsculas)", () => {
    const plan = planMaterialForProduct(ELASTIC, [
      { id: "g-el", kind: "elastic", options: [{ name: "rosa ", wire: null }] },
    ]);
    expect(plan).toMatchObject({ kind: "append", groupId: "g-el" });
    if (plan.kind === "append")
      expect(plan.options.map((o) => o.name)).toEqual(["Preto", "Branco"]);
  });

  it("tudo já no produto: nada a fazer", () => {
    expect(
      planMaterialForProduct(WIRE, [
        {
          ...wireGroup,
          options: [
            { name: "Dourado", wire: WIRE_O },
            { name: "Prata", wire: WIRE_O },
          ],
        },
      ]),
    ).toEqual({ kind: "present" });
  });

  it("arame: mesmo tipo soma as cores; outro tipo ou produto sem arame não", () => {
    expect(planMaterialForProduct(WIRE, [wireGroup])).toMatchObject({
      kind: "append",
      groupId: "g-wire",
    });
    expect(
      planMaterialForProduct(WIRE, [
        {
          ...wireGroup,
          options: [
            {
              name: "Dourado",
              wire: { style: "spiral", diameterMm: 12, pitchPerInch: 4 },
            },
          ],
        },
      ]),
    ).toMatchObject({ kind: "blocked" });
    expect(planMaterialForProduct(WIRE, [])).toMatchObject({
      kind: "blocked",
    });
  });

  it("miolo novo entra no grupo de miolo que já existe", () => {
    expect(
      planMaterialForProduct(INTERIOR, [
        {
          id: "g-mi",
          kind: "interior",
          options: [{ name: "Mensal", wire: null }],
        },
      ]),
    ).toMatchObject({ kind: "append", groupId: "g-mi" });
  });

  it("material sem cor ou que não vira opção fica de fora", () => {
    expect(
      planMaterialForProduct({ ...ELASTIC, colors: [] }, []),
    ).toMatchObject({ kind: "blocked" });
    expect(planMaterialForProduct(SIZE, [])).toMatchObject({
      kind: "blocked",
    });
  });
});
