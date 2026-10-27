import { describe, expect, it } from "vitest";
import {
  buildProductFromMaterials,
  COMMON_COLORS,
  formatSizeCm,
  type Material,
  materialInputSchema,
} from "./materials";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const base = { colors: [] as Material["colors"], size: null, coverType: null };
const A5: Material = {
  ...base,
  id: id(1),
  kind: "size",
  name: "A5",
  size: { presetKey: "a5", trimWidth: 155, trimHeight: 215 },
};
const A4: Material = {
  ...base,
  id: id(2),
  kind: "size",
  name: "A4",
  size: { presetKey: "a4", trimWidth: 217, trimHeight: 302 },
};
const HUGE: Material = {
  ...base,
  id: id(3),
  kind: "size",
  name: "Gigante",
  size: { presetKey: null, trimWidth: 400, trimHeight: 420 },
};
const DURA: Material = {
  ...base,
  id: id(10),
  kind: "cover_type",
  name: "Capa dura",
  coverType: "hard_wrap",
};
const MOLE: Material = {
  ...base,
  id: id(11),
  kind: "cover_type",
  name: "Capa mole",
  coverType: "flexible",
};
const WIRE: Material = {
  ...base,
  id: id(20),
  kind: "wire",
  name: "Arame wire-o",
  colors: [
    { name: "Dourado", hex: "#c9a227" },
    { name: "Prata", hex: "#c0c0c0" },
    { name: "Preto", hex: "#1f1f1f" },
  ],
};
const ENVELOPE: Material = {
  ...base,
  id: id(21),
  kind: "envelope",
  name: "Envelope canguru",
  colors: [
    { name: "Rosa", hex: "#f4b6c8" },
    { name: "Transparente", hex: "#e6f0f4" },
  ],
};
const PAUTADO: Material = {
  ...base,
  id: id(30),
  kind: "interior",
  name: "Pautado",
};
const LISO: Material = { ...base, id: id(31), kind: "interior", name: "Liso" };
const ALL = [A5, A4, HUGE, DURA, MOLE, WIRE, ENVELOPE, PAUTADO, LISO];

describe("buildProductFromMaterials", () => {
  it("monta o gabarito do tamanho com o tipo de capa escolhido", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [{ sizeId: A5.id, coverTypeId: DURA.id, priceCents: 5990 }],
      colored: [],
      interiorIds: [],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.sizes).toHaveLength(1);
    const [size] = r.sizes;
    expect(size?.label).toBe("A5");
    expect(size?.presetKey).toBe("a5");
    expect(size?.priceCents).toBe(5990);
    expect(size?.spec).toMatchObject({
      trimWidth: 155,
      trimHeight: 215,
      coverType: "hard_wrap",
    });
    expect(r.groups).toEqual([]);
  });

  it("com mais de um tipo de capa, o nome do tamanho diz qual é", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [
        { sizeId: A5.id, coverTypeId: DURA.id, priceCents: 6990 },
        { sizeId: A5.id, coverTypeId: MOLE.id, priceCents: 4990 },
      ],
      colored: [],
      interiorIds: [],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.sizes.map((s) => s.label)).toEqual([
      "A5 · Capa dura",
      "A5 · Capa mole",
    ]);
    expect(r.sizes.map((s) => s.spec.coverType)).toEqual([
      "hard_wrap",
      "flexible",
    ]);
  });

  it("ignora a mesma combinação repetida", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [
        { sizeId: A5.id, coverTypeId: DURA.id, priceCents: 1 },
        { sizeId: A5.id, coverTypeId: DURA.id, priceCents: 2 },
      ],
      colored: [],
      interiorIds: [],
    });
    expect(r.ok && r.sizes).toHaveLength(1);
  });

  it("troca para A3 quando o tamanho não cabe em A4", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [{ sizeId: A4.id, coverTypeId: DURA.id, priceCents: 1 }],
      colored: [],
      interiorIds: [],
    });
    expect(r.ok && r.sizes[0]?.spec.sheet).toBe("A3");
  });

  it("recusa tamanho que não cabe nem em A3", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [{ sizeId: HUGE.id, coverTypeId: DURA.id, priceCents: 1 }],
      colored: [],
      interiorIds: [],
    });
    expect(r.ok).toBe(false);
  });

  it("recusa ids de outro tipo ou desconhecidos", () => {
    const sizes = (sizeId: string, coverTypeId: string) => ({
      sizes: [{ sizeId, coverTypeId, priceCents: 1 }],
      colored: [],
      interiorIds: [],
    });
    expect(buildProductFromMaterials(ALL, sizes(DURA.id, DURA.id)).ok).toBe(
      false,
    );
    expect(buildProductFromMaterials(ALL, sizes(A5.id, A4.id)).ok).toBe(false);
    expect(buildProductFromMaterials(ALL, sizes(id(99), DURA.id)).ok).toBe(
      false,
    );
    expect(
      buildProductFromMaterials(ALL, {
        ...sizes(A5.id, DURA.id),
        colored: [{ materialId: PAUTADO.id, colors: ["x"] }],
      }).ok,
    ).toBe(false);
    expect(
      buildProductFromMaterials(ALL, {
        ...sizes(A5.id, DURA.id),
        interiorIds: [WIRE.id],
      }).ok,
    ).toBe(false);
  });

  it("arame vira grupo wire com cor; envelope vira informativo; miolos viram um grupo só", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [{ sizeId: A5.id, coverTypeId: DURA.id, priceCents: 1 }],
      colored: [
        { materialId: ENVELOPE.id, colors: ["Rosa"] },
        { materialId: WIRE.id, colors: ["Preto", "Dourado", "Inexistente"] },
      ],
      interiorIds: [LISO.id, PAUTADO.id, LISO.id],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.groups).toEqual([
      {
        name: "Arame wire-o",
        kind: "wire",
        options: [
          { name: "Dourado", colorHex: "#c9a227" },
          { name: "Preto", colorHex: "#1f1f1f" },
        ],
      },
      {
        name: "Miolo",
        kind: "interior",
        options: [{ name: "Liso" }, { name: "Pautado" }],
      },
      { name: "Envelope canguru", kind: "info", options: [{ name: "Rosa" }] },
    ]);
  });

  it("material sem nenhuma cor escolhida fica de fora", () => {
    const r = buildProductFromMaterials(ALL, {
      sizes: [{ sizeId: A5.id, coverTypeId: DURA.id, priceCents: 1 }],
      colored: [{ materialId: WIRE.id, colors: ["Inexistente"] }],
      interiorIds: [],
    });
    expect(r.ok && r.groups).toEqual([]);
  });
});

describe("materialInputSchema", () => {
  it("exige ao menos uma cor e nomes de cor únicos", () => {
    expect(
      materialInputSchema.safeParse({ kind: "wire", name: "Arame", colors: [] })
        .success,
    ).toBe(false);
    expect(
      materialInputSchema.safeParse({
        kind: "wire",
        name: "Arame",
        colors: [
          { name: "Rosa", hex: "#ffffff" },
          { name: "rosa", hex: "#000000" },
        ],
      }).success,
    ).toBe(false);
    const ok = materialInputSchema.safeParse({
      kind: "bookmark",
      name: "Fita",
      colors: [{ name: "Rosa", hex: "#F2A7C3" }],
    });
    expect(
      ok.success && ok.data.kind === "bookmark" && ok.data.colors[0]?.hex,
    ).toBe("#f2a7c3");
  });

  it("valida as medidas do tamanho", () => {
    const size = (w: number) => ({
      kind: "size",
      name: "X",
      size: { presetKey: null, trimWidth: w, trimHeight: 200 },
    });
    expect(materialInputSchema.safeParse(size(10)).success).toBe(false);
    expect(materialInputSchema.safeParse(size(150)).success).toBe(true);
  });

  it("cores comuns têm nomes únicos e hex válido", () => {
    for (const colors of Object.values(COMMON_COLORS)) {
      expect(new Set(colors.map((c) => c.name)).size).toBe(colors.length);
      for (const c of colors) expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("formatSizeCm", () => {
  it("mostra em centímetros com vírgula", () => {
    expect(formatSizeCm({ trimWidth: 155, trimHeight: 215 })).toBe(
      "15,5 × 21,5 cm",
    );
  });
});
