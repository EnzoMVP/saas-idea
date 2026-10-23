import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  formatBrl,
  formatDateTime,
  jpegComponents,
  normalizeHex,
  type OrderItemInput,
  type OrderPdfInput,
  pieceLabelParts,
  prepareOrder,
  renderItemPdf,
  renderOrderPdf,
  renderTestSheetPdf,
} from "../src/pdf";
import { mmToPt } from "../src/units";
import { A5, A6, fontBytes, spec } from "./helpers";
import { testPattern } from "./png";

const A4_PT = [mmToPt(210), mmToPt(297)];
const A3_PT = [mmToPt(297), mmToPt(420)];

function item(overrides: Partial<OrderItemInput> = {}): OrderItemInput {
  return {
    productName: "Agenda",
    sizeLabel: "A5",
    spec: A5,
    quantity: 1,
    options: [{ label: "Miolo", value: "Diário" }],
    design: {
      background: {
        kind: "art",
        artId: "art",
        pixelSize: { width: 190, height: 260 },
      },
      backCover: { kind: "same_as_front" },
      textBoxes: [
        {
          id: "t",
          text: "Ana Clara",
          fontId: "noto",
          colorHex: "#333",
          fontSize: 10,
          x: 20,
          y: 150,
          width: 130,
          align: "center",
          plate: {
            enabled: true,
            colorHex: "#fff",
            opacity: 0.8,
            radius: 2,
            padding: 2,
          },
        },
      ],
    },
    ...overrides,
  };
}

function order(items: OrderItemInput[]): OrderPdfInput {
  return {
    order: {
      number: 1234,
      createdAt: "2026-10-23T17:30:00Z",
      customerName: "Ana Clara",
      customerWhatsapp: "(11) 98765-4321",
      totalCents: 12990,
    },
    items,
    assets: {
      images: { art: testPattern(190, 260) },
      fonts: { noto: fontBytes() },
    },
  };
}

async function pageSizes(bytes: Uint8Array): Promise<number[][]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((p) => {
    const { width, height } = p.getSize();
    return [width, height];
  });
}

function expectSize(actual: number[] | undefined, expected: number[]) {
  expect(actual?.[0]).toBeCloseTo(expected[0] ?? 0, 1);
  expect(actual?.[1]).toBeCloseTo(expected[1] ?? 0, 1);
}

describe("renderOrderPdf", () => {
  it("ficha + folhas: A5 (2 folhas) + A6 ×2 (2 folhas)", async () => {
    const input = order([
      item(),
      item({
        sizeLabel: "A6",
        spec: A6,
        quantity: 2,
        design: {
          background: { kind: "solid", colorHex: "#ffcc00" },
          backCover: { kind: "solid", colorHex: "#000" },
          textBoxes: [],
        },
      }),
    ]);
    const bytes = await renderOrderPdf(input);
    expect(new TextDecoder().decode(bytes.slice(0, 8))).toBe("%PDF-1.7");
    const sizes = await pageSizes(bytes);
    expect(sizes).toHaveLength(5);
    for (const s of sizes) expectSize(s, A4_PT);
  });

  it("peça que exige A3 é impressa em A3 com aviso", async () => {
    const input = order([
      item({ sizeLabel: "Universitário", spec: spec(207, 280) }),
    ]);
    const [prepared] = prepareOrder(input);
    expect(prepared?.spec.sheet).toBe("A3");
    expect(prepared?.warnings.join()).toMatch(/A3/);
    const sizes = await pageSizes(await renderOrderPdf(input));
    expect(sizes).toHaveLength(3);
    expectSize(sizes[0], A4_PT);
    expectSize(sizes[1], A3_PT);
    expectSize(sizes[2], A3_PT);
  });

  it("muitos itens continuam a ficha em outra página", async () => {
    const items = Array.from({ length: 6 }, () => item());
    const sizes = await pageSizes(await renderOrderPdf(order(items)));
    // 6 itens × 2 folhas + 2 páginas de ficha
    expect(sizes).toHaveLength(14);
  });

  it("imagem ausente e fonte ausente geram erro claro", async () => {
    const noImage = order([item()]);
    noImage.assets.images = {};
    await expect(renderOrderPdf(noImage)).rejects.toThrow(/imagem "art"/);
    const noFont = order([item()]);
    noFont.assets.fonts = {};
    await expect(renderOrderPdf(noFont)).rejects.toThrow(/fonte "noto"/);
  });
});

describe("renderItemPdf", () => {
  it("só as folhas do item", async () => {
    const input = order([item(), item({ spec: A6, quantity: 3 })]);
    expect(await pageSizes(await renderItemPdf(input, 0))).toHaveLength(2);
    expect(await pageSizes(await renderItemPdf(input, 1))).toHaveLength(3);
    await expect(renderItemPdf(input, 5)).rejects.toThrow(/não existe/);
  });
});

describe("renderTestSheetPdf", () => {
  it("uma página no tamanho da folha", async () => {
    const a4 = await pageSizes(await renderTestSheetPdf(A5));
    expect(a4).toHaveLength(1);
    expectSize(a4[0], A4_PT);
    const a3 = await pageSizes(await renderTestSheetPdf(spec(207, 280)));
    expectSize(a3[0], A3_PT);
  });
});

describe("prepareOrder: avisos", () => {
  it("baixa resolução na frente", () => {
    const [p] = prepareOrder(order([item()]));
    // 190 px em 161 mm de largura... cover-fit pela altura: 260 px / 221 mm ≈ 29 DPI
    expect(p?.warnings).toContain("Imagem em baixa resolução (frente: 29 DPI)");
    expect(p?.front.background.kind).toBe("image");
  });

  it("texto que não cabe e caractere ausente", () => {
    const base = item();
    const long = "Texto enorme ".repeat(20);
    const box = base.design.textBoxes[0];
    if (!box) throw new Error("sem caixa");
    const [p] = prepareOrder(
      order([
        item({
          design: {
            ...base.design,
            textBoxes: [
              { ...box, text: long },
              { ...box, id: "u", text: "Olá ☃" },
            ],
          },
        }),
      ]),
    );
    expect(p?.warnings.some((w) => w.includes("não coube"))).toBe(true);
    expect(p?.warnings.some((w) => w.includes("☃"))).toBe(true);
  });

  it("contracapa igual à capa: mesmo fundo, sem textos", () => {
    const [p] = prepareOrder(order([item()]));
    expect(p?.back.texts).toEqual([]);
    expect(p?.back.background).toEqual(p?.front.background);
    expect(p?.back.geometry.bindingBox.x).toBe(143);
  });

  it("quantidade × (frente + verso) peças", () => {
    const [p] = prepareOrder(order([item({ spec: A6, quantity: 3 })]));
    const ids = p?.sheets.flatMap((s) => s.placements.map((pl) => pl.pieceId));
    expect(ids).toEqual([
      "1:front",
      "1:back",
      "2:front",
      "2:back",
      "3:front",
      "3:back",
    ]);
  });
});

describe("utilitários", () => {
  it("normalizeHex", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("12ab34")).toBe("#12ab34");
    expect(() => normalizeHex("red")).toThrow(/cor inválida/);
  });

  it("jpegComponents detecta CMYK", () => {
    const sof = (components: number) =>
      new Uint8Array([
        0xff,
        0xd8,
        0xff,
        0xe0,
        0x00,
        0x04,
        0x00,
        0x00,
        0xff,
        0xc0,
        0x00,
        0x11,
        0x08,
        0x00,
        0x10,
        0x00,
        0x10,
        components,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
      ]);
    expect(jpegComponents(sof(3))).toBe(3);
    expect(jpegComponents(sof(4))).toBe(4);
    expect(jpegComponents(new Uint8Array([0xff, 0xd8, 0x00]))).toBeNull();
  });

  it("imagem CMYK é recusada", async () => {
    const input = order([item()]);
    input.assets.images.art = new Uint8Array([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x10, 0x04, 0,
      0, 0, 0, 0, 0, 0,
    ]);
    await expect(renderOrderPdf(input)).rejects.toThrow(/CMYK/);
  });

  it("formatBrl e formatDateTime", () => {
    expect(formatBrl(123456)).toBe("R$ 1.234,56");
    expect(formatDateTime("2026-10-23T17:30:00Z")).toBe("23/10/2026 14:30");
  });

  it("legenda da peça", () => {
    const info = {
      orderNumber: 1234,
      itemIndex: 2,
      itemCount: 3,
      customerName: " Ana Clara ",
    };
    const p = pieceLabelParts(info, "front", 1, 1);
    expect(p.before + p.name + p.after).toBe(
      "#1234 · item 2/3 · Ana Clara · frente",
    );
    const q = pieceLabelParts(info, "back", 2, 3);
    expect(q.before + q.name + q.after).toBe(
      "#1234 · item 2/3 · Ana Clara · verso · cópia 2/3",
    );
  });
});
