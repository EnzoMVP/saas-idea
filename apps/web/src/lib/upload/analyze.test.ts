import type { DpiSize } from "@capaki/db/art-dpi";
import { DEFAULT_SPEC } from "@capaki/print-engine";
import { describe, expect, it } from "vitest";
import { analyzeHeader, analyzeSources, summarize } from "./analyze";
import type { UploadSource } from "./sources";

const sizes: DpiSize[] = [
  {
    sizeId: "a5",
    sizeLabel: "A5",
    productId: "p",
    productName: "Agenda",
    printSpec: {
      ...DEFAULT_SPEC,
      trimWidth: 155,
      trimHeight: 215,
      coverType: "flexible",
    },
  },
  {
    sizeId: "a4",
    sizeLabel: "A4",
    productId: "p",
    productName: "Agenda",
    printSpec: {
      ...DEFAULT_SPEC,
      trimWidth: 217,
      trimHeight: 302,
      coverType: "flexible",
    },
  },
];

const pngHead = (w: number, h: number) => {
  const b = new Uint8Array(40);
  b.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82,
  ]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};

const source = (
  name: string,
  head: Uint8Array | null,
  contentType: UploadSource["contentType"] = "image/png",
): UploadSource => ({
  id: name,
  fileName: name,
  path: name,
  size: 1000,
  contentType,
  read: async () => head ?? new Uint8Array(),
  readHead: async () => head ?? new Uint8Array(),
});

describe("analyzeHeader", () => {
  it("avisa DPI baixo por tamanho (ok no A5, baixo no A4)", () => {
    // 1900×2600: A5 flexível 298 DPI; A4 (223×308 mm) → 1100×1500 → A5 ~172 ok, A4 1100/(223/25,4)=125 baixo (limite 150)
    const item = analyzeHeader(
      source("a.png", null),
      pngHead(1100, 1500),
      sizes,
    );
    expect(item.error).toBeNull();
    expect(item.lowDpi.map((d) => d.sizeId)).toEqual(["a4"]);
  });

  it("PDF não tem DPI antes de rasterizar; lixo vira erro", () => {
    expect(
      analyzeHeader(source("k.pdf", null, "application/pdf"), null, sizes),
    ).toMatchObject({ error: null, pixelSize: null });
    expect(
      analyzeHeader(source("x.png", null), new Uint8Array(50), sizes).error,
    ).toMatch(/ler/);
  });
});

describe("analyzeSources + summarize", () => {
  it("analisa em paralelo e resume por tamanho", async () => {
    const items = await analyzeSources(
      [
        source("boa.png", pngHead(2500, 3500)),
        source("media.png", pngHead(1100, 1500)),
        source("ruim.png", pngHead(600, 800)),
        source("kit.pdf", null, "application/pdf"),
        source("quebrada.png", new Uint8Array(10)),
      ],
      sizes,
    );
    const s = summarize(items);
    expect(s).toMatchObject({
      ready: 4,
      unreadable: 1,
      pdfs: 1,
      lowDpiItems: 2,
      totalBytes: 5000,
    });
    expect(s.bySize.map((b) => [b.sizeId, b.count])).toEqual([
      ["a4", 2],
      ["a5", 1],
    ]);
    expect(s.bySize.find((b) => b.sizeId === "a5")?.minDpi).toBe(91);
  });
});
