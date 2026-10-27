import { DEFAULT_SPEC } from "@capaki/print-engine";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { listDpiSizes, syncDesigns } from "./catalog";
import { getSystemDb, withStore } from "./client";
import { coverArts, designs, productSizes, products, stores } from "./schema";

// Requer o Postgres local (pnpm infra:up && pnpm db:migrate).
describe("syncDesigns", () => {
  const sys = getSystemDb();
  const tag = `sync${Date.now()}`;
  let storeId = "";

  afterAll(async () => {
    if (storeId) await sys.delete(stores).where(eq(stores.id, storeId));
  });

  it("cria um modelo por capa pronta × produto disponível e acompanha mudanças", async () => {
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

    // Pela transação da loja (RLS), como o painel faz.
    const first = await withStore(storeId, (tx) => syncDesigns(tx, storeId));
    expect(first).toEqual({ activated: 3, deactivated: 0 });

    // Idempotente.
    expect(await syncDesigns(sys, storeId)).toEqual({
      activated: 0,
      deactivated: 0,
    });

    const rows = await sys
      .select({
        productId: designs.productId,
        artId: designs.coverArtId,
        active: designs.active,
      })
      .from(designs)
      .where(eq(designs.storeId, storeId));
    const pairs = rows.map(
      (r) => `${r.productId === agenda.id ? "agenda" : "caderno"}:${r.artId}`,
    );
    expect(pairs.sort()).toEqual(
      [
        `agenda:${all.id}`,
        `caderno:${all.id}`,
        `caderno:${onlyCaderno.id}`,
      ].sort(),
    );

    // Tirar a capa "a" da agenda desativa o modelo (sem apagar).
    await sys
      .update(coverArts)
      .set({ productIds: [caderno.id] })
      .where(eq(coverArts.id, all.id));
    expect(await syncDesigns(sys, storeId)).toEqual({
      activated: 0,
      deactivated: 1,
    });
    const [inactive] = await sys
      .select()
      .from(designs)
      .where(
        and(eq(designs.productId, agenda.id), eq(designs.coverArtId, all.id)),
      );
    expect(inactive?.active).toBe(false);

    // Voltar a disponibilidade reativa a mesma linha.
    await sys
      .update(coverArts)
      .set({ productIds: null })
      .where(eq(coverArts.id, all.id));
    expect(await syncDesigns(sys, storeId)).toEqual({
      activated: 1,
      deactivated: 0,
    });

    // Produto inativo desativa os modelos dele.
    await sys
      .update(products)
      .set({ active: false })
      .where(eq(products.id, caderno.id));
    expect(await syncDesigns(sys, storeId)).toEqual({
      activated: 0,
      deactivated: 2,
    });

    const dpiSizes = await listDpiSizes(sys, storeId);
    expect(dpiSizes.map((s) => [s.productName, s.sizeLabel])).toEqual([
      ["Agenda", "A5"],
    ]);
  });
});
