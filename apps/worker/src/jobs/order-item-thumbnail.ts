// Miniatura leve (~20 KB, webp) da frente de um item, mantida no histórico mesmo após a entrega (§7).
// Mesma geometria e mesmo layout de texto do PDF (@capaki/print-engine), desenhada com sharp:
// fundo recortado na área de corte + textos como paths SVG.

import { getSystemDb, schema } from "@capaki/db";
import {
  type CoverDesign,
  coverFitRect,
  layoutTextBox,
  loadFont,
  type PrintSpec,
  pieceGeometry,
  roundedRectPath,
  textGradient,
  toSvgPath,
} from "@capaki/print-engine";
import { getObjectBytes, keys, putObject } from "@capaki/storage";
import { and, eq } from "drizzle-orm";
import sharp, { type Sharp } from "sharp";
import { defineJob } from "../define";
import { imageSources, imageUses, loadFontBytes } from "../lib/pdf-assets";

const { orderItems } = schema;

export const THUMB_WIDTH = 360;

const escapeAttr = (s: string) => s.replace(/[^#0-9a-fA-F]/g, "");

/** Renderiza a miniatura (webp) de uma capa. Exportada para testes. */
export async function renderThumbnail(input: {
  spec: PrintSpec;
  design: CoverDesign;
  /** Bytes da imagem de fundo (versão web basta), se o fundo for imagem. */
  background: Uint8Array | null;
  fonts: Record<string, Uint8Array>;
  width?: number;
}): Promise<Uint8Array> {
  const geo = pieceGeometry(input.spec, "front");
  const trim = geo.trimBox;
  const width = input.width ?? THUMB_WIDTH;
  const s = width / trim.width; // px por mm
  const height = Math.round(trim.height * s);

  let base: Sharp;
  const bg = input.design.background;
  if (bg.kind === "solid" || !input.background) {
    const color = bg.kind === "solid" ? bg.colorHex : "#e5e7eb";
    base = sharp({ create: { width, height, channels: 3, background: color } });
  } else {
    const draw = coverFitRect(bg.pixelSize, geo.printBox, bg.adjust);
    const dw = Math.max(width, Math.round(draw.width * s));
    const dh = Math.max(height, Math.round(draw.height * s));
    const resized = await sharp(input.background)
      .rotate()
      .resize(dw, dh, { fit: "fill" })
      .toBuffer();
    const left = Math.min(
      Math.max(0, Math.round((trim.x - draw.x) * s)),
      dw - width,
    );
    const top = Math.min(
      Math.max(0, Math.round((trim.y - draw.y) * s)),
      dh - height,
    );
    base = sharp(
      await sharp(resized).extract({ left, top, width, height }).toBuffer(),
    );
  }

  const paths: string[] = [];
  const defs: string[] = [];
  for (const box of input.design.textBoxes) {
    const bytes = input.fonts[box.fontId];
    if (!bytes || !box.text.trim()) continue;
    const layout = layoutTextBox(box, loadFont(bytes), geo.safeBox);
    if (box.plate?.enabled && layout.plateRect)
      paths.push(
        `<path d="${toSvgPath(roundedRectPath(layout.plateRect, box.plate.radius))}" fill="${escapeAttr(box.plate.colorHex)}" fill-opacity="${Math.min(1, Math.max(0, box.plate.opacity))}"/>`,
      );
    const g = textGradient(box, layout.textRect);
    if (g) {
      const id = `g${defs.length}`;
      const stops = g.stops
        .map(
          (st) =>
            `<stop offset="${st.offset}" stop-color="${escapeAttr(st.colorHex)}"/>`,
        )
        .join("");
      defs.push(
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">${stops}</linearGradient>`,
      );
      paths.push(`<path d="${layout.path}" fill="url(#${id})"/>`);
    } else
      paths.push(
        `<path d="${layout.path}" fill="${escapeAttr(box.colorHex)}"/>`,
      );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${trim.x} ${trim.y} ${trim.width} ${trim.height}">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${paths.join("")}</svg>`;
  const out = await base
    .composite(
      paths.length ? [{ input: Buffer.from(svg), top: 0, left: 0 }] : [],
    )
    .webp({ quality: 72, effort: 4 })
    .toBuffer();
  return new Uint8Array(out);
}

export async function renderItemThumbnail(
  storeId: string,
  orderItemId: string,
): Promise<string | null> {
  const db = getSystemDb();
  const [item] = await db
    .select()
    .from(orderItems)
    .where(
      and(eq(orderItems.id, orderItemId), eq(orderItems.storeId, storeId)),
    );
  if (!item) return null;
  const front = imageUses(item.design, item.printSpec).filter(
    (u) =>
      (item.design.background.kind === "art" &&
        u.id === item.design.background.artId) ||
      (item.design.background.kind === "upload" &&
        u.id === item.design.background.uploadId),
  );
  let background: Uint8Array | null = null;
  const use = front[0];
  if (use) {
    const src = (await imageSources(storeId, [use])).get(use.id);
    const key = src?.webKey ?? src?.originalKey;
    if (key) background = await getObjectBytes(key);
  }
  const bytes = await renderThumbnail({
    spec: item.printSpec,
    design: item.design,
    background,
    fonts: await loadFontBytes(storeId, [item.design]),
  });
  const key = keys.orderItemThumb(storeId, item.id);
  await putObject(key, bytes, "image/webp");
  await db
    .update(orderItems)
    .set({ thumbKey: key })
    .where(eq(orderItems.id, item.id));
  return key;
}

export const orderItemThumbnailJob = defineJob({
  name: "order-item.thumbnail",
  concurrency: 2,
  async handler({ storeId, orderItemId }) {
    await renderItemThumbnail(storeId, orderItemId);
  },
});
