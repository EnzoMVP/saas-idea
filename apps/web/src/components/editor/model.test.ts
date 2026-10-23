// Paridade editor × PDF: o texto do editor sai do mesmo `layoutTextBox` que o `prepareItem` do PDF usa,
// e nenhum componente do editor/3D desenha texto da cliente com o motor de texto do navegador.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { roundedRectPath, toSvgPath } from "@capaki/print-engine";
import { createFontResolver, prepareItem } from "@capaki/print-engine/pdf";
import { describe, expect, it } from "vitest";
import { buildCoverModel, collectWarnings } from "./model";
import { box, design, FONT_BYTES, fontFor, SPEC } from "./test-fixtures";

const sample = design([
  box(),
  box({
    id: "ano",
    text: "Agenda 2027 — ação & coração",
    fontId: "platform:noto-bold",
    fontSize: 6,
    x: 30,
    y: 175,
    width: 90,
    align: "right",
    plate: {
      enabled: true,
      colorHex: "#ffffff",
      opacity: 0.8,
      radius: 2,
      padding: 1.5,
    },
  }),
  box({
    id: "longo",
    text: "Um texto comprido demais para esta caixa",
    width: 20,
    y: 60,
  }),
]);

describe("paridade editor × PDF", () => {
  const item = prepareItem(
    {
      productName: "Agenda",
      sizeLabel: "A5",
      spec: SPEC,
      design: sample,
      quantity: 1,
      options: [],
    },
    createFontResolver({
      "platform:noto": FONT_BYTES.regular,
      "platform:noto-bold": FONT_BYTES.bold,
    }),
  );
  const model = buildCoverModel(SPEC, sample, "front", fontFor);

  it("os contornos do texto são idênticos aos do PDF", () => {
    expect(model.texts).toHaveLength(item.front.texts.length);
    model.texts.forEach((t, i) => {
      const pdf = item.front.texts[i];
      expect(t.layout?.path).toBe(pdf?.layout.path);
      expect(t.layout?.fontSize).toBe(pdf?.layout.fontSize);
      expect(t.layout?.box).toEqual(pdf?.layout.box);
      expect(t.layout?.path.length).toBeGreaterThan(20);
    });
  });

  it("a tarja tem o mesmo contorno que o PDF desenha", () => {
    const pdf = item.front.texts[1];
    const plate = sample.textBoxes[1]?.plate;
    if (!pdf?.layout.plateRect || !plate) throw new Error("sem tarja");
    expect(model.texts[1]?.platePath).toBe(
      toSvgPath(roundedRectPath(pdf.layout.plateRect, plate.radius)),
    );
    expect(model.texts[0]?.platePath).toBeNull();
  });

  it("fundo e geometria iguais (frente e contracapa)", () => {
    const back = buildCoverModel(SPEC, sample, "back", fontFor);
    expect(model.geometry).toEqual(item.front.geometry);
    expect(back.geometry).toEqual(item.back.geometry);
    const pdfBg = item.front.background;
    expect(model.background).toEqual(pdfBg);
    expect(back.background).toEqual(item.back.background);
    expect(back.texts).toEqual([]);
  });

  it("avisos: texto que não cabe e DPI baixo", () => {
    const warnings = collectWarnings(model);
    expect(warnings).toContainEqual({
      kind: "text_overflow",
      textBoxId: "longo",
    });
    const lowRes = buildCoverModel(
      SPEC,
      {
        ...sample,
        background: {
          kind: "upload",
          uploadId: "u",
          pixelSize: { width: 600, height: 800 },
        },
      },
      "front",
      fontFor,
    );
    const low = collectWarnings(lowRes).find((w) => w.kind === "low_dpi");
    expect(low).toBeDefined();
    expect(item.warnings.some((w) => w.includes("baixa resolução"))).toBe(
      false,
    );
  });

  it("sem fonte carregada, não há layout (o editor mostra carregando)", () => {
    const m = buildCoverModel(SPEC, sample, "front", () => undefined);
    expect(m.texts.every((t) => t.layout === null)).toBe(true);
  });
});

describe("texto da cliente nunca usa o motor de texto do navegador", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const files = ["editor", "preview3d"].flatMap((dir) => walk(join(root, dir)));

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) return walk(p);
      return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
    });
  }

  it("sem Konva Text, fillText ou Text do drei", () => {
    expect(files.length).toBeGreaterThan(3);
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/\bfillText\s*\(/);
      expect(src, file).not.toMatch(
        /import\s*\{[^}]*\bText\b[^}]*\}\s*from\s*"react-konva"/,
      );
      expect(src, file).not.toMatch(/\bKonva\.Text\b/);
      expect(src, file).not.toMatch(
        /import\s*\{[^}]*\bText\b[^}]*\}\s*from\s*"@react-three\/drei"/,
      );
    }
  });
});
