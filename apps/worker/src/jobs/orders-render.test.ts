// Miniatura e PDF do pedido. O teste de ponta a ponta usa o Postgres e o S3 locais (pnpm infra:up).

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getSystemDb, schema } from "@capaki/db";
import {
  type CoverDesign,
  DEFAULT_SPEC,
  layoutTextBox,
  loadFont,
  type PrintSpec,
  pieceGeometry,
} from "@capaki/print-engine";
import {
  deletePrefix,
  ensureBucket,
  getObjectBytes,
  keys,
  putObject,
} from "@capaki/storage";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { imageUses, resampleForPrint, targetSizes } from "../lib/pdf-assets";
import { renderItemThumbnail, renderThumbnail } from "./order-item-thumbnail";
import { orderPdfVersion, renderOrder } from "./order-render-pdf";

const noto = new Uint8Array(
  readFileSync(
    new URL(
      "../../../../packages/print-engine/assets/fonts/NotoSans-Regular.ttf",
      import.meta.url,
    ),
  ),
);
const spec: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "hard_wrap",
};

async function gradientPng(width: number, height: number): Promise<Uint8Array> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g"><stop offset="0" stop-color="#f9a8d4"/><stop offset="1" stop-color="#60a5fa"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

function design(bg: CoverDesign["background"]): CoverDesign {
  return {
    background: bg,
    textBoxes: [
      {
        id: "nome",
        text: "Ana Clara",
        fontId: "f",
        colorHex: "#3b2f2f",
        fontSize: 14,
        x: 30,
        y: 150,
        width: 110,
        align: "center",
        plate: {
          enabled: true,
          colorHex: "#ffffff",
          opacity: 0.8,
          radius: 2,
          padding: 2,
        },
      },
    ],
    backCover: { kind: "same_as_front" },
  };
}

describe("reamostragem para o PDF", () => {
  it("reduz para 300 DPI efetivos na printBox e nunca amplia", () => {
    const big = imageUses(
      design({
        kind: "art",
        artId: "a",
        pixelSize: { width: 6000, height: 8000 },
      }),
      spec,
    );
    const size = targetSizes(big).get("a");
    // printBox 185 × 245 mm a 300 DPI ≈ 2186 × 2894 px (cover-fit corta o excesso)
    expect(size?.width).toBeGreaterThanOrEqual(2186);
    expect(size?.width).toBeLessThanOrEqual(2200);
    const small = imageUses(
      design({
        kind: "art",
        artId: "b",
        pixelSize: { width: 800, height: 1000 },
      }),
      spec,
    );
    expect(targetSizes(small).get("b")).toEqual({ width: 800, height: 1000 });
  });

  it("usa o maior tamanho quando a mesma arte aparece em gabaritos diferentes", () => {
    const a6: PrintSpec = { ...spec, trimWidth: 112, trimHeight: 153 };
    const d = design({
      kind: "art",
      artId: "a",
      pixelSize: { width: 6000, height: 8000 },
    });
    const both = targetSizes([...imageUses(d, a6), ...imageUses(d, spec)]);
    expect(both.get("a")).toEqual(targetSizes(imageUses(d, spec)).get("a"));
  });

  it("gera imagem sRGB sem transparência (degradê liso vai sem perda, em PNG)", async () => {
    const out = await resampleForPrint(await gradientPng(400, 500), {
      width: 200,
      height: 250,
    });
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({
      format: "png",
      width: 200,
      height: 250,
      space: "srgb",
      hasAlpha: false,
    });
  });
});

describe("miniatura", () => {
  it("cor sólida + texto: webp leve na proporção do corte", async () => {
    const out = await renderThumbnail({
      spec,
      design: design({ kind: "solid", colorHex: "#fde68a" }),
      background: null,
      fonts: { f: noto },
    });
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(360);
    expect(meta.height).toBe(Math.round((215 * 360) / 155));
    expect(out.byteLength).toBeLessThan(25_000);
  });

  it("imagem de fundo recortada na área de corte", async () => {
    const out = await renderThumbnail({
      spec,
      design: design({
        kind: "art",
        artId: "a",
        pixelSize: { width: 1200, height: 1600 },
      }),
      background: await gradientPng(1200, 1600),
      fonts: { f: noto },
    });
    expect(out.byteLength).toBeLessThan(25_000);
    const { data } = await sharp(out)
      .raw()
      .toBuffer({ resolveWithObject: true });
    // canto esquerdo puxa para o rosa do gradiente, direito para o azul
    expect(data[0]).toBeGreaterThan(data[2] ?? 0);
  });

  it("degradê do texto: começa na primeira cor e termina na segunda", async () => {
    const box = {
      id: "nome",
      text: "MMMMMMMM",
      fontId: "f",
      colorHex: "#ff0000",
      gradient: { toHex: "#0000ff", direction: "horizontal" as const },
      fontSize: 18,
      x: 25,
      y: 100,
      width: 120,
      align: "center" as const,
    };
    const width = 720;
    const out = await renderThumbnail({
      spec,
      design: {
        background: { kind: "solid", colorHex: "#ffffff" },
        textBoxes: [box],
        backCover: { kind: "same_as_front" },
      },
      background: null,
      fonts: { f: noto },
      width,
    });
    const geo = pieceGeometry(spec, "front");
    const { textRect } = layoutTextBox(box, loadFont(noto), geo.safeBox);
    const s = width / geo.trimBox.width;
    const { data, info } = await sharp(out)
      .raw()
      .toBuffer({ resolveWithObject: true });
    // Linha horizontal no meio do texto: pixels de tinta (não brancos), da esquerda para a direita.
    const row = Math.round(
      (textRect.y + textRect.height / 2 - geo.trimBox.y) * s,
    );
    const ink: [number, number, number][] = [];
    for (let x = 0; x < info.width; x++) {
      const i = (row * info.width + x) * info.channels;
      const px: [number, number, number] = [
        data[i] ?? 0,
        data[i + 1] ?? 0,
        data[i + 2] ?? 0,
      ];
      if (px[0] + px[1] + px[2] < 500) ink.push(px);
    }
    expect(ink.length).toBeGreaterThan(20);
    const first = ink[0] as [number, number, number];
    const last = ink[ink.length - 1] as [number, number, number];
    expect(first[0]).toBeGreaterThan(first[2] + 100); // vermelho
    expect(last[2]).toBeGreaterThan(last[0] + 100); // azul
  });
});

describe("PDF do pedido (ponta a ponta)", () => {
  const db = getSystemDb();
  let storeId = "";

  afterAll(async () => {
    if (!storeId) return;
    await deletePrefix(keys.storePrefix(storeId));
    for (const t of [
      schema.orderItems,
      schema.orders,
      schema.coverArts,
      schema.fonts,
    ])
      await db.delete(t).where(eq(t.storeId, storeId));
    await db.delete(schema.stores).where(eq(schema.stores.id, storeId));
  });

  it("gera o PDF do pedido e de cada item, e a miniatura", async () => {
    await ensureBucket();
    const tag = randomUUID().slice(0, 8);
    const [store] = await db
      .insert(schema.stores)
      .values({
        ownerUserId: `pdf-${tag}`,
        slug: `pdf-${tag}`,
        name: "Loja PDF",
        whatsapp: "5511999990000",
      })
      .returning();
    if (!store) throw new Error("loja");
    storeId = store.id;
    const fontKey = keys.font(storeId, randomUUID(), "ttf");
    await putObject(fontKey, noto, "font/ttf");
    const [font] = await db
      .insert(schema.fonts)
      .values({
        storeId,
        family: "Noto Sans",
        source: "upload",
        fileKey: fontKey,
        licenseConfirmed: true,
      })
      .returning();
    const artId = randomUUID();
    const originalKey = keys.artOriginal(storeId, artId, "png");
    await putObject(originalKey, await gradientPng(2400, 3200), "image/png");
    await db.insert(schema.coverArts).values({
      id: artId,
      storeId,
      fileName: "g.png",
      status: "ready",
      originalKey,
      pixelWidth: 2400,
      pixelHeight: 3200,
    });
    const d = design({
      kind: "art",
      artId,
      pixelSize: { width: 2400, height: 3200 },
    });
    const box = d.textBoxes[0];
    if (box && font) box.fontId = font.id;
    const [order] = await db
      .insert(schema.orders)
      .values({
        storeId,
        number: 1,
        status: "approved",
        customerName: "Ana Clara",
        customerWhatsapp: "5511988887777",
        trackingToken: `tok-${tag}-${randomUUID()}`,
        totalCents: 12000,
        creditsRequired: 1,
      })
      .returning();
    if (!order) throw new Error("pedido");
    const [item] = await db
      .insert(schema.orderItems)
      .values({
        storeId,
        orderId: order.id,
        position: 0,
        mode: "diy",
        productName: "Agenda 2027",
        sizeLabel: "A5",
        printSpec: spec,
        unitPriceCents: 6000,
        quantity: 2,
        design: d,
        options: [
          {
            groupId: "g",
            groupName: "Cor do arame",
            groupKind: "wire",
            optionId: "o",
            optionName: "Dourado",
          },
        ],
      })
      .returning();
    if (!item) throw new Error("item");

    const pdfKey = await renderOrder(storeId, order.id);
    expect(pdfKey).toBe(
      keys.orderPdf(storeId, order.id, orderPdfVersion([item])),
    );
    const pdf = await getObjectBytes(pdfKey ?? "");
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    const itemPdf = await getObjectBytes(
      keys.orderItemPdf(storeId, order.id, item.id, 1),
    );
    expect(itemPdf.byteLength).toBeGreaterThan(1000);
    const [saved] = await db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, order.id));
    expect(saved?.pdfKey).toBe(pdfKey);
    expect(saved?.pdfGeneratedAt).not.toBeNull();

    const thumbKey = await renderItemThumbnail(storeId, item.id);
    expect(thumbKey).toBe(keys.orderItemThumb(storeId, item.id));
    const thumb = await getObjectBytes(thumbKey ?? "");
    expect(thumb.byteLength).toBeLessThan(25_000);
  });
});
