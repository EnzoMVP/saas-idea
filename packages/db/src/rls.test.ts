import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getSystemDb, withStore } from "./client";
import { products, stores } from "./schema";

// Requer o Postgres local (pnpm infra:up && pnpm db:migrate).
describe("isolamento por loja (RLS)", () => {
  const sys = getSystemDb();
  const tag = `rls${Date.now()}`;
  const ids: string[] = [];

  afterAll(async () => {
    for (const id of ids) await sys.delete(stores).where(eq(stores.id, id));
  });

  it("uma loja nunca vê nem altera dados de outra", async () => {
    const [a, b] = await sys
      .insert(stores)
      .values([
        {
          ownerUserId: `${tag}a`,
          slug: `${tag}-a`,
          name: "A",
          whatsapp: "5511900000001",
        },
        {
          ownerUserId: `${tag}b`,
          slug: `${tag}-b`,
          name: "B",
          whatsapp: "5511900000002",
        },
      ])
      .returning();
    if (!a || !b) throw new Error("falha ao criar lojas");
    ids.push(a.id, b.id);
    await sys.insert(products).values([
      { storeId: a.id, name: "Agenda A", kind: "agenda" },
      { storeId: b.id, name: "Agenda B", kind: "agenda" },
    ]);

    const seenByA = await withStore(a.id, (tx) => tx.select().from(products));
    expect(seenByA.map((p) => p.name)).toEqual(["Agenda A"]);

    const storesSeenByA = await withStore(a.id, (tx) =>
      tx.select().from(stores),
    );
    expect(storesSeenByA.map((s) => s.id)).toEqual([a.id]);

    await expect(
      withStore(a.id, (tx) =>
        tx
          .insert(products)
          .values({ storeId: b.id, name: "intrusa", kind: "agenda" }),
      ),
    ).rejects.toThrow();

    const updated = await withStore(a.id, (tx) =>
      tx
        .update(products)
        .set({ name: "hack" })
        .where(eq(products.storeId, b.id))
        .returning(),
    );
    expect(updated).toHaveLength(0);

    await sys.delete(products).where(eq(products.storeId, a.id));
    await sys.delete(products).where(eq(products.storeId, b.id));
  });
});
