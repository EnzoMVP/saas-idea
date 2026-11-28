import { DEFAULT_SPEC, type PrintSpec } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import {
  artDpiBySize,
  artDpiForSpec,
  buildImportReport,
  type DpiSize,
  type ImportReportArt,
} from "./art-dpi";

const spec = (
  trimWidth: number,
  trimHeight: number,
  coverType: PrintSpec["coverType"],
): PrintSpec => ({ ...DEFAULT_SPEC, trimWidth, trimHeight, coverType });

const sizes: DpiSize[] = [
  {
    sizeId: "a5",
    sizeLabel: "A5",
    productId: "agenda",
    productName: "Agenda",
    printSpec: spec(155, 215, "hard_wrap"), // printBox 185 × 245
  },
  {
    sizeId: "a5f",
    sizeLabel: "A5 flexível",
    productId: "agenda",
    productName: "Agenda",
    printSpec: spec(155, 215, "flexible"), // printBox 161 × 221
  },
  {
    sizeId: "univ",
    sizeLabel: "Universitário",
    productId: "caderno",
    productName: "Caderno",
    printSpec: spec(207, 280, "hard_flush"), // printBox 213 × 286
  },
];

const big = { width: 1900, height: 2600 };
const small = { width: 600, height: 800 };

describe("artDpiForSpec", () => {
  it("usa a printBox (com sangria/dobra) e o eixo limitante do cover-fit", () => {
    // 1900 / (185 / 25,4) = 260,86
    expect(artDpiForSpec(big, spec(155, 215, "hard_wrap"))).toBe(260);
    // 2600 / (221 / 25,4) = 298,8 (altura limita)
    expect(artDpiForSpec(big, spec(155, 215, "flexible"))).toBe(298);
    // 1900 / (213 / 25,4) = 226,57
    expect(artDpiForSpec(big, spec(207, 280, "hard_flush"))).toBe(226);
    // 800 / (221 / 25,4) = 91,9
    expect(artDpiForSpec(small, spec(155, 215, "flexible"))).toBe(91);
  });

  it("zoom manual reduz o DPI na mesma proporção", () => {
    const base = artDpiForSpec(big, spec(155, 215, "hard_wrap"));
    const zoomed = artDpiForSpec(big, spec(155, 215, "hard_wrap"), {
      zoom: 2,
      offsetX: 0,
      offsetY: 0,
    });
    expect(zoomed).toBe(Math.floor(1900 / (185 / 25.4) / 2));
    expect(zoomed).toBeLessThan(base);
  });

  it("imagem deitada num tamanho em pé: o eixo vertical limita", () => {
    // 2600×1900 em 161×221: escala = max(161/2600, 221/1900) → altura cobre, 1900/(221/25,4)=218,4
    expect(
      artDpiForSpec({ width: 2600, height: 1900 }, spec(155, 215, "flexible")),
    ).toBe(218);
  });
});

describe("artDpiBySize", () => {
  it("calcula para todos os tamanhos quando a capa está em todos os produtos", () => {
    const r = artDpiBySize(big, sizes);
    expect(r.map((d) => [d.sizeId, d.dpi, d.low])).toEqual([
      ["a5", 260, false],
      ["a5f", 298, false],
      ["univ", 226, false],
    ]);
  });

  it("filtra pelos produtos onde a capa aparece", () => {
    const r = artDpiBySize(big, sizes, ["caderno"]);
    expect(r.map((d) => d.sizeId)).toEqual(["univ"]);
  });

  it("marca DPI baixo (< 150) por tamanho", () => {
    // 1500 px de largura: A5 205, universitário 178 DPI. Nada baixo: imagem comum da internet passa.
    expect(
      artDpiBySize({ width: 1500, height: 2050 }, sizes).some((d) => d.low),
    ).toBe(false);
    const r = artDpiBySize({ width: 1000, height: 1370 }, sizes);
    // 1000/(185/25,4)=137 baixo; flexível: 1370/(221/25,4)=157 ok; universitário: 1000/(213/25,4)=119 baixo
    expect(r.map((d) => [d.sizeId, d.low])).toEqual([
      ["a5", true],
      ["a5f", false],
      ["univ", true],
    ]);
  });

  it("aplica o ajuste manual do tamanho certo", () => {
    const r = artDpiBySize(big, sizes, null, {
      univ: { zoom: 1.5, offsetX: 0, offsetY: 0 },
    });
    expect(r.find((d) => d.sizeId === "univ")?.dpi).toBe(
      Math.floor(1900 / (213 / 25.4) / 1.5),
    );
    expect(r.find((d) => d.sizeId === "a5")?.dpi).toBe(260);
  });
});

describe("buildImportReport", () => {
  const art = (over: Partial<ImportReportArt>): ImportReportArt => ({
    id: "x",
    fileName: "x.png",
    status: "ready",
    error: null,
    pixelWidth: 1900,
    pixelHeight: 2600,
    productIds: null,
    ...over,
  });

  it("conta prontas, falhas, ignoradas e DPI baixo por tamanho", () => {
    const report = buildImportReport(
      [
        art({ id: "1", fileName: "ursinho.png" }),
        art({
          id: "2",
          fileName: "pequena.png",
          pixelWidth: 600,
          pixelHeight: 800,
        }),
        art({
          id: "3",
          fileName: "so-caderno.png",
          pixelWidth: 1000,
          pixelHeight: 1370,
          productIds: ["caderno"],
        }),
        art({
          id: "4",
          fileName: "quebrada.png",
          status: "failed",
          error: "Arquivo corrompido",
        }),
      ],
      sizes,
      [{ fileName: "repetida.png", reason: "Já está na biblioteca" }],
      new Date("2026-10-23T12:00:00Z"),
    );
    expect(report.total).toBe(4);
    expect(report.ready).toBe(3);
    expect(report.failed).toEqual([
      { artId: "4", fileName: "quebrada.png", error: "Arquivo corrompido" },
    ]);
    expect(report.skipped).toHaveLength(1);
    expect(
      report.lowDpi.map((l) => [l.artId, l.sizes.map((s) => s.sizeId)]),
    ).toEqual([
      ["2", ["a5", "a5f", "univ"]],
      ["3", ["univ"]],
    ]);
    expect(report.lowDpiBySize).toEqual([
      { sizeId: "a5", name: "Agenda A5", count: 1 },
      { sizeId: "a5f", name: "Agenda A5 flexível", count: 1 },
      { sizeId: "univ", name: "Caderno Universitário", count: 2 },
    ]);
    expect(report.finishedAt).toBe("2026-10-23T12:00:00.000Z");
  });
});
