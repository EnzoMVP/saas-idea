// Gera PDFs de amostra em packages/print-engine/tmp/ para conferência visual.
// Uso: pnpm --filter @capaki/print-engine sample

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DEFAULT_SPEC, type PrintSpec } from "../src";
import {
  type OrderPdfInput,
  renderItemPdf,
  renderOrderPdf,
  renderTestSheetPdf,
} from "../src/pdf";
import { testPattern } from "../test/png";

const out = new URL("../tmp/", import.meta.url);
mkdirSync(out, { recursive: true });

const font = (name: string) =>
  new Uint8Array(
    readFileSync(new URL(`../assets/fonts/${name}`, import.meta.url)),
  );

const a5: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "flexible",
};
const a6: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 112,
  trimHeight: 153,
  coverType: "hard_flush",
};

const input: OrderPdfInput = {
  order: {
    number: 1234,
    createdAt: "2026-10-23T17:30:00Z",
    customerName: "Ana Clara de Souza Albuquerque",
    customerWhatsapp: "(11) 98765-4321",
    totalCents: 15990,
    storeName: "Papelaria da Júlia",
  },
  items: [
    {
      productName: "Agenda 2027",
      sizeLabel: "A5",
      spec: a5,
      quantity: 1,
      options: [
        { label: "Miolo", value: "Diário com espaço para anotações" },
        { label: "Calendário", value: "2027 com feriados nacionais" },
        { label: "Arame", value: "Wire-o dourado" },
      ],
      design: {
        background: {
          kind: "art",
          artId: "art-a5",
          pixelSize: { width: 1913, height: 2610 },
        },
        backCover: { kind: "same_as_front" },
        textBoxes: [
          {
            id: "t1",
            text: "Ana Clara",
            fontId: "noto-bold",
            colorHex: "#7a1f3d",
            fontSize: 14,
            x: 18,
            y: 150,
            width: 135,
            align: "center",
            plate: {
              enabled: true,
              colorHex: "#ffffff",
              opacity: 0.85,
              radius: 3,
              padding: 3,
            },
          },
          {
            id: "t2",
            text: "2027",
            fontId: "noto",
            colorHex: "#ffffff",
            fontSize: 10,
            x: 18,
            y: 185,
            width: 135,
            align: "right",
          },
        ],
      },
    },
    {
      productName: "Caderno de receitas com nome bem comprido",
      sizeLabel: "A6",
      spec: a6,
      quantity: 2,
      options: [{ label: "Miolo", value: "Pautado" }],
      design: {
        background: {
          kind: "upload",
          uploadId: "upload-a6",
          adjust: { zoom: 1.4, offsetX: 20, offsetY: -10 },
          pixelSize: { width: 600, height: 800 },
        },
        backCover: { kind: "solid", colorHex: "#f4c2c2" },
        textBoxes: [
          {
            id: "t1",
            text: "Receitas da Vovó Conceição Aparecida",
            fontId: "noto-bold",
            colorHex: "#1f2937",
            fontSize: 9,
            x: 20,
            y: 20,
            width: 80,
            align: "left",
            plate: {
              enabled: true,
              colorHex: "#fde68a",
              opacity: 1,
              radius: 1.5,
              padding: 1.5,
            },
          },
        ],
      },
    },
  ],
  assets: {
    images: {
      "art-a5": testPattern(1913, 2610),
      "upload-a6": testPattern(600, 800),
    },
    fonts: {
      noto: font("NotoSans-Regular.ttf"),
      "noto-bold": font("NotoSans-Bold.ttf"),
    },
  },
};

const files: [string, Promise<Uint8Array>][] = [
  ["pedido-1234.pdf", renderOrderPdf(input)],
  ["pedido-1234-item-2.pdf", renderItemPdf(input, 1)],
  ["teste-a5.pdf", renderTestSheetPdf(a5)],
  ["teste-a5-dobra.pdf", renderTestSheetPdf({ ...a5, coverType: "hard_wrap" })],
  ["teste-a6.pdf", renderTestSheetPdf(a6)],
  [
    "teste-universitario.pdf",
    renderTestSheetPdf({ ...a5, trimWidth: 207, trimHeight: 280 }),
  ],
];
for (const [name, pdf] of files) {
  const bytes = await pdf;
  writeFileSync(new URL(name, out), bytes);
  console.log(`${name}: ${(bytes.length / 1024).toFixed(0)} KB`);
}
