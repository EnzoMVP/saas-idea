// Playground de desenvolvimento do editor de capa + 3D (404 em produção).
// Usa os produtos/tamanhos/opções/fontes da loja demo (DEV_FAKE_SELLER_SLUG, padrão ana-papelaria).
import { getSystemDb, schema } from "@capaki/db";
import { asc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listFontsForStore } from "@/lib/fonts/server";
import { Playground, type PlaygroundProduct } from "./playground";

export const metadata: Metadata = { title: "Playground do editor" };

export default async function DevEditorPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const slug = process.env.DEV_FAKE_SELLER_SLUG || "ana-papelaria";
  const db = getSystemDb();
  const [store] = await db
    .select()
    .from(schema.stores)
    .where(eq(schema.stores.slug, slug));
  if (!store)
    return (
      <p className="p-6 text-sm">
        Loja demo “{slug}” não encontrada. Rode <code>pnpm db:seed</code> e{" "}
        <code>pnpm db:seed-fonts</code>.
      </p>
    );

  const products = await db
    .select()
    .from(schema.products)
    .where(eq(schema.products.storeId, store.id))
    .orderBy(asc(schema.products.position));
  const productIds = products.map((p) => p.id);
  const sizes = productIds.length
    ? await db
        .select()
        .from(schema.productSizes)
        .where(inArray(schema.productSizes.productId, productIds))
        .orderBy(asc(schema.productSizes.position))
    : [];
  const groups = productIds.length
    ? await db
        .select()
        .from(schema.optionGroups)
        .where(inArray(schema.optionGroups.productId, productIds))
    : [];
  const opts = groups.length
    ? await db
        .select()
        .from(schema.options)
        .where(
          inArray(
            schema.options.groupId,
            groups.map((g) => g.id),
          ),
        )
        .orderBy(asc(schema.options.position))
    : [];

  const data: PlaygroundProduct[] = products.map((p) => {
    const groupOf = (kind: string) =>
      groups.find((g) => g.productId === p.id && g.kind === kind);
    const optionsOf = (kind: string) =>
      opts.filter((o) => o.groupId === groupOf(kind)?.id);
    return {
      id: p.id,
      name: p.name,
      defaultTextLayout: p.defaultTextLayout,
      sizes: sizes
        .filter((s) => s.productId === p.id)
        .map((s) => ({ id: s.id, label: s.label, spec: s.printSpec })),
      wires: optionsOf("wire").map((o) => ({
        name: o.name,
        colorHex: o.colorHex ?? "#c0c0c0",
      })),
      backCovers: optionsOf("back_cover").flatMap((o) =>
        o.backCover ? [{ name: o.name, backCover: o.backCover }] : [],
      ),
    };
  });

  const fontIds = products.flatMap((p) =>
    p.defaultTextLayout.map((b) => b.fontId),
  );
  const fonts = await listFontsForStore(store.id, fontIds);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-4 md:py-8">
      <Playground storeName={store.name} products={data} fonts={fonts} />
    </main>
  );
}
