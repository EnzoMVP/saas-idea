import { DEFAULT_SPEC } from "@capaki/print-engine";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { listDpiSizes } from "./catalog";
import { getSystemDb, withStore } from "./client";
import { coverArts, designs, productSizes, products, stores } from "./schema";

// Requer o Postgres local (pnpm infra:up && pnpm db:migrate).
describe("listDpiSizes", () => {
  const sys = getSystemDb();
  const tag = `sync${Date.now()}`;
  let storeId = "";

  afterAll(async () => {
    if (storeId) await sys.delete(stores).where(eq(stores.id, storeId));
  });

  it("lista só tamanhos ativos de produtos ativos", async () => {
    const [store] = await sys
      .insert(stores)
      .values({
        ownerUserId: tag,
        slug: tag,
        name: "Sync",
        whatsapp: "5511900000009",
      })
      .returning();
    if (!store) throw new Error("loja");
    storeId = store.id;

    const [agenda, caderno] = await sys
      .insert(products)
      .values([
        { storeId, name: "Agenda", kind: "agenda", position: 0 },
        { storeId, name: "Caderno", kind: "caderno", position: 1 },
      ])
      .returning();
    if (!agenda || !caderno) throw new Error("produtos");
    await sys.insert(productSizes).values({
      storeId,
      productId: agenda.id,
      label: "A5",
      printSpec: {
        ...DEFAULT_SPEC,
        trimWidth: 155,
        trimHeight: 215,
        coverType: "flexible",
      },
      priceCents: 100,
    });

    const [all, onlyCaderno, processing, back] = await sys
      .insert(coverArts)
      .values([
        { storeId, fileName: "a.png", status: "ready" },
        {
          storeId,
          fileName: "b.png",
          status: "ready",
          productIds: [caderno.id],
        },
        { storeId, fileName: "c.png", status: "processing" },
        { storeId, fileName: "d.png", status: "ready", usage: "back" },
      ])
      .returning();
    if (!all || !onlyCaderno || !processing || !back) throw new Error("capas");

    await sys
      .update(products)
      .set({ active: false })
      .where(eq(products.id, caderno.id));

    const dpiSizes = await listDpiSizes(sys, storeId);
    expect(dpiSizes.map((s) => [s.productName, s.sizeLabel])).toEqual([
      ["Agenda", "A5"],
    ]);
  });
});
