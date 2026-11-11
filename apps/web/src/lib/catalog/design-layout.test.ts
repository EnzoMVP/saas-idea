import type { CoverDesign, TextBox } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  type ArtBackground,
  artDesign,
  effectiveTextLayout,
  keepArtBackground,
  sameTextLayout,
} from "./design-layout";

const box = (over: Partial<TextBox> = {}): TextBox => ({
  id: "nome",
  text: "Seu nome",
  fontId: "platform:dancing-script",
  colorHex: "#333333",
  fontSize: 12,
  x: 20,
  y: 150,
  width: 120,
  align: "center",
  ...over,
});

const art: ArtBackground = {
  artId: "3f6a1f8e-0000-4000-8000-000000000001",
  pixelSize: { width: 1900, height: 2600 },
};

describe("effectiveTextLayout", () => {
  const product = [box(), box({ id: "ano", text: "2027", y: 30 })];

  it("sem layout próprio usa o padrão do produto", () => {
    expect(effectiveTextLayout(null, product)).toEqual({
      boxes: product,
      custom: false,
    });
    expect(effectiveTextLayout(undefined, product).custom).toBe(false);
  });

  it("layout próprio vence, mesmo vazio (modelo sem texto)", () => {
    const own = [box({ text: "Ana" })];
    expect(effectiveTextLayout(own, product)).toEqual({
      boxes: own,
      custom: true,
    });
    expect(effectiveTextLayout([], product)).toEqual({
      boxes: [],
      custom: true,
    });
  });

  it("devolve cópias (editar não altera a origem)", () => {
    const r = effectiveTextLayout(null, product);
    expect(r.boxes[0]).not.toBe(product[0]);
    (r.boxes[0] as TextBox).text = "x";
    expect(product[0]?.text).toBe("Seu nome");
  });
});

describe("artDesign", () => {
  it("fundo é a capa, sem ajuste quando não há", () => {
    const d = artDesign(art, [box()]);
    expect(d.background).toEqual({
      kind: "art",
      artId: art.artId,
      pixelSize: art.pixelSize,
    });
    expect(d.textBoxes).toEqual([box()]);
    expect(d.backCover).toEqual({ kind: "same_as_front" });
  });

  it("leva o enquadramento do modelo no tamanho", () => {
    const adjust = { zoom: 1.4, offsetX: 3, offsetY: -2 };
    expect(artDesign({ ...art, adjust }, []).background).toEqual({
      kind: "art",
      artId: art.artId,
      pixelSize: art.pixelSize,
      adjust,
    });
  });
});

describe("keepArtBackground", () => {
  const base = artDesign(art, [box()]);

  it("mantém as caixas editadas", () => {
    const next: CoverDesign = { ...base, textBoxes: [box({ text: "Bia" })] };
    expect(keepArtBackground(next, art).textBoxes).toEqual([
      box({ text: "Bia" }),
    ]);
  });

  it("desfaz troca de fundo para cor sólida ou foto enviada", () => {
    for (const background of [
      { kind: "solid", colorHex: "#ffffff" },
      {
        kind: "upload",
        uploadId: "u1",
        pixelSize: { width: 10, height: 10 },
      },
    ] as const) {
      const r = keepArtBackground({ ...base, background }, art);
      expect(r.background).toEqual(base.background);
    }
  });

  it("desfaz troca para outra capa e volta ao ajuste original", () => {
    const adjust = { zoom: 2, offsetX: 0, offsetY: 0 };
    const r = keepArtBackground(
      {
        ...base,
        background: {
          kind: "art",
          artId: "outra",
          pixelSize: { width: 1, height: 1 },
          adjust: { zoom: 3, offsetX: 1, offsetY: 1 },
        },
      },
      { ...art, adjust },
    );
    expect(r.background).toEqual({ kind: "art", ...art, adjust });
  });

  it("aceita o enquadramento mexido na tela (só para conferir)", () => {
    const adjust = { zoom: 1.2, offsetX: 1, offsetY: 0 };
    const r = keepArtBackground(
      { ...base, background: { kind: "art", ...art, adjust } },
      art,
    );
    expect(r.background).toEqual({ kind: "art", ...art, adjust });
  });
});

describe("sameTextLayout", () => {
  it("iguais com chaves em outra ordem e hex em maiúsculas", () => {
    const a = [box({ plate: plate() })];
    const b = [
      {
        align: "center",
        width: 120,
        y: 150,
        x: 20,
        fontSize: 12,
        colorHex: "#333333".toUpperCase(),
        fontId: "platform:dancing-script",
        text: "Seu nome",
        id: "nome",
        plate: { ...plate(), colorHex: "#FFFFFF" },
      } satisfies TextBox,
    ];
    expect(sameTextLayout(a, b)).toBe(true);
  });

  it("diferentes por posição, texto, ordem, quantidade ou tarja", () => {
    const a = [box(), box({ id: "ano", text: "2027" })];
    expect(sameTextLayout(a, [box({ x: 21 }), a[1] as TextBox])).toBe(false);
    expect(sameTextLayout(a, [box({ text: "Ana" }), a[1] as TextBox])).toBe(
      false,
    );
    expect(sameTextLayout(a, [...a].reverse())).toBe(false);
    expect(sameTextLayout(a, a.slice(0, 1))).toBe(false);
    expect(sameTextLayout([box()], [box({ plate: plate() })])).toBe(false);
    expect(sameTextLayout([], [])).toBe(true);
  });

  it("degradê conta como diferença; hex em maiúsculas não", () => {
    const g = { toHex: "#8e44ad", direction: "horizontal" } as const;
    expect(sameTextLayout([box()], [box({ gradient: g })])).toBe(false);
    expect(
      sameTextLayout(
        [box({ gradient: g })],
        [box({ gradient: { ...g, direction: "vertical" } })],
      ),
    ).toBe(false);
    expect(
      sameTextLayout(
        [box({ gradient: g })],
        [box({ gradient: { ...g, toHex: "#8E44AD" } })],
      ),
    ).toBe(true);
  });
});

function plate(): NonNullable<TextBox["plate"]> {
  return {
    enabled: true,
    colorHex: "#ffffff",
    opacity: 0.8,
    radius: 2,
    padding: 1.5,
  };
}
