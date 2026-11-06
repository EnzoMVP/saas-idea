import type { CoverDesign } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import { artDesign } from "../../lib/catalog/design-layout";
import {
  backCoverFor,
  buildInitialDesign,
  defaultOptionIds,
  FALLBACK_SPEC,
} from "../../lib/storefront/design";
import type { OptionGroupView, OptionView } from "../../lib/storefront/types";
import { productPreview3DProps } from "./product-preview-props";

const opt = (o: Partial<OptionView> & { id: string }): OptionView => ({
  name: o.id,
  photoUrl: null,
  colorHex: null,
  wire: null,
  backCover: null,
  spreadImageUrl: null,
  interiorLayout: null,
  patternImageUrl: null,
  themeId: null,
  ...o,
});

const groups: OptionGroupView[] = [
  {
    id: "gw",
    name: "Arame",
    kind: "wire",
    defaultOptionId: "w2",
    options: [
      opt({ id: "w1", colorHex: "#c9a227" }),
      opt({
        id: "w2",
        colorHex: "#e8a0b4",
        wire: { style: "spiral", diameterMm: 12.7, pitchPerInch: 4 },
      }),
    ],
  },
  {
    id: "ge",
    name: "Envelope",
    kind: "envelope",
    defaultOptionId: "e1",
    options: [
      opt({ id: "e1", colorHex: "#9cc3e6" }),
      opt({
        id: "e2",
        colorHex: "#ffffff",
        themeId: "t-floral",
        patternImageUrl: "https://cdn/e2.webp",
      }),
    ],
  },
  {
    id: "gi",
    name: "Miolo",
    kind: "interior",
    defaultOptionId: null,
    options: [opt({ id: "i1", spreadImageUrl: "https://cdn/i1.webp" })],
  },
  {
    id: "gb",
    name: "Contracapa",
    kind: "back_cover",
    defaultOptionId: null,
    options: [
      opt({ id: "b1", backCover: { kind: "solid", colorHex: "#efe6d8" } }),
    ],
  },
];

const spec = FALLBACK_SPEC;
const art = { artId: "a1", pixelSize: { width: 2000, height: 2800 } };
const layout = [
  {
    id: "t1",
    text: "Maria",
    fontId: "f1",
    colorHex: "#222222",
    fontSize: 12,
    x: 20,
    y: 40,
    width: 100,
    align: "center" as const,
  },
];

describe("productPreview3DProps", () => {
  it("traduz as opções escolhidas para o 3D (arame, envelope, miolo, folhas)", () => {
    const design: CoverDesign = artDesign(art, layout);
    const p = productPreview3DProps({
      spec,
      design: { ...design, backCover: { kind: "solid", colorHex: "#efe6d8" } },
      fonts: [],
      images: {},
      groups,
      optionIds: { gw: "w2", ge: "e2", gi: "i1", gb: "b1" },
      productKind: "caderno",
    });
    expect(p.wireColorHex).toBe("#e8a0b4");
    expect(p.wire).toEqual({
      style: "spiral",
      diameterMm: 12.7,
      pitchPerInch: 4,
    });
    expect(p.accessories).toEqual({
      envelopeHex: "#ffffff",
      envelopeImageUrl: "https://cdn/e2.webp",
      bookmarkHex: null,
      elasticHex: null,
    });
    expect(p.spreadImageUrl).toBe("https://cdn/i1.webp");
    expect(p.insideLayers).toEqual([{ kind: "back_cover" }]);
    expect(p.backCover).toEqual({ kind: "solid", colorHex: "#efe6d8" });
    expect(p.productKind).toBe("caderno");
  });

  it("painel (modelo pronto) e loja (cliente abrindo o modelo) dão as mesmas props do 3D", () => {
    const themeIds = ["t-floral"];
    const optionIds = defaultOptionIds(groups, themeIds);
    // Loja: tela de personalização, estado inicial do modelo pronto.
    const customer = buildInitialDesign({
      art,
      textLayout: layout,
      layoutSpec: spec,
      spec,
      backCover: backCoverFor(groups, optionIds),
    });
    // Painel: editor do modelo pronto + contracapa das opções padrão.
    const seller = {
      ...artDesign(art, layout),
      backCover: backCoverFor(groups, optionIds),
    };
    const common = {
      spec,
      fonts: [],
      images: {},
      groups,
      optionIds,
      productKind: "agenda" as const,
    };
    expect(productPreview3DProps({ ...common, design: seller })).toEqual(
      productPreview3DProps({ ...common, design: customer }),
    );
    // O envelope do tema da capa vem marcado nos dois lados.
    expect(optionIds.ge).toBe("e2");
  });
});
