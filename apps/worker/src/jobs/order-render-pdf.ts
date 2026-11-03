// Gera o PDF do pedido (só as folhas de capa e contracapa) e um PDF por item, na aprovação ou após correção (§3.5, §5.3).

import { getSystemDb, schema } from "@capaki/db";
import { isPrintableStatus } from "@capaki/domain";
import {
  type OrderPdfInput,
  renderItemPdf,
  renderOrderPdf,
} from "@capaki/print-engine/pdf";
import { deleteObject, keys, putObject } from "@capaki/storage";
import { and, asc, eq } from "drizzle-orm";
import { defineJob } from "../define";
import { imageUses, loadFontBytes, loadPrintImages } from "../lib/pdf-assets";

const { orders, orderItems, stores } = schema;

/** Versão do arquivo do pedido: soma das versões dos itens (só cresce a cada correção). */
export function orderPdfVersion(items: readonly { version: number }[]): number {
  return items.reduce((s, i) => s + i.version, 0);
}

export async function renderOrder(
  storeId: string,
  orderId: string,
): Promise<string | null> {
  const db = getSystemDb();
  const [row] = await db
    .select({ order: orders, storeName: stores.name })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
  if (!row || !isPrintableStatus(row.order.status)) return null;
  const { order } = row;
  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.position));

  const uses = items.flatMap((i) => imageUses(i.design, i.printSpec));
  const input: OrderPdfInput = {
    order: {
      number: order.number,
      createdAt: order.submittedAt,
      customerName: order.customerName ?? "",
      customerWhatsapp: order.customerWhatsapp ?? "",
      totalCents: order.totalCents,
      storeName: row.storeName,
    },
    items: items.map((i) => ({
      productName: i.productName,
      sizeLabel: i.sizeLabel,
      spec: i.printSpec,
      design: i.design,
      quantity: i.quantity,
      options: i.options.map((o) => ({
        label: o.groupName,
        value: o.optionName,
      })),
      warnings:
        i.version > 1 ? [`Corrigido pela vendedora (versão ${i.version})`] : [],
    })),
    assets: {
      images: await loadPrintImages(storeId, uses),
      fonts: await loadFontBytes(
        storeId,
        items.map((i) => i.design),
      ),
    },
  };

  const version = orderPdfVersion(items);
  const pdfKey = keys.orderPdf(storeId, order.id, version);
  await putObject(pdfKey, await renderOrderPdf(input), "application/pdf");
  for (const [index, item] of items.entries()) {
    await putObject(
      keys.orderItemPdf(storeId, order.id, item.id, item.version),
      await renderItemPdf(input, index),
      "application/pdf",
    );
  }
  await db
    .update(orders)
    .set({ pdfKey, pdfGeneratedAt: new Date() })
    .where(eq(orders.id, order.id));
  if (order.pdfKey && order.pdfKey !== pdfKey)
    await deleteObject(order.pdfKey).catch(() => {});
  return pdfKey;
}

export const orderRenderPdfJob = defineJob({
  name: "order.render-pdf",
  concurrency: 1,
  async handler({ storeId, orderId }) {
    await renderOrder(storeId, orderId);
  },
});
