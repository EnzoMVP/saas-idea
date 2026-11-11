// Só desenvolvimento: pedidos de exemplo na loja demo (pnpm --filter @capaki/worker seed:orders).
// Rode depois de `pnpm db:seed`. Cria (se faltar) fontes da plataforma usadas pelo layout demo
// — com o arquivo Noto Sans como substituto —, duas capas geradas e alguns pedidos em estados
// diferentes. Com o worker rodando, as miniaturas e o PDF aparecem em seguida.
import { readFileSync } from "node:fs";
import { getSystemDb, schema } from "@capaki/db";
import { changeOrderStatus, dispatchJobs, placeOrder } from "@capaki/orders";
import { ensureBucket, keys, putObject } from "@capaki/storage";
import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";

const db = getSystemDb();
const SLUG = process.env.DEV_FAKE_SELLER_SLUG || "ana-papelaria";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

await ensureBucket();
const [store] = await db
  .select()
  .from(schema.stores)
  .where(eq(schema.stores.slug, SLUG));
if (!store) throw new Error(`loja ${SLUG} não existe: rode pnpm db:seed`);
const storeId = store.id;

const noto = readFileSync(
  new URL(
    "../../../packages/print-engine/assets/fonts/NotoSans-Regular.ttf",
    import.meta.url,
  ),
);
for (const family of ["Great Vibes", "Poppins"]) {
  const [exists] = await db
    .select()
    .from(schema.fonts)
    .where(and(isNull(schema.fonts.storeId), eq(schema.fonts.family, family)));
  if (exists) continue;
  const [row] = await db
    .insert(schema.fonts)
    .values({
      family,
      source: "platform",
      fileKey: "pendente",
      category: "modernas",
    })
    .returning();
  if (!row) continue;
  const fileKey = keys.font(null, row.id, "ttf");
  await putObject(fileKey, noto, "font/ttf");
  await db
    .update(schema.fonts)
    .set({ fileKey })
    .where(eq(schema.fonts.id, row.id));
}

async function art(
  name: string,
  from: string,
  to: string,
  w: number,
  h: number,
) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.38}" r="${w * 0.26}" fill="#fff" fill-opacity="0.55"/><circle cx="${w * 0.36}" cy="${h * 0.24}" r="${w * 0.09}" fill="#fff" fill-opacity="0.55"/><circle cx="${w * 0.64}" cy="${h * 0.24}" r="${w * 0.09}" fill="#fff" fill-opacity="0.55"/></svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const [row] = await db
    .insert(schema.coverArts)
    .values({
      storeId: storeId,
      fileName: name,
      status: "uploading",
      pixelWidth: w,
      pixelHeight: h,
    })
    .returning();
  if (!row) throw new Error("arte");
  const originalKey = keys.artOriginal(storeId, row.id, "png");
  const webKey = keys.artWeb(storeId, row.id);
  const thumbKey = keys.artThumb(storeId, row.id);
  await putObject(originalKey, png, "image/png");
  await putObject(
    webKey,
    await sharp(png).resize(1200).webp().toBuffer(),
    "image/webp",
  );
  await putObject(
    thumbKey,
    await sharp(png).resize(400).webp({ quality: 78 }).toBuffer(),
    "image/webp",
  );
  await db
    .update(schema.coverArts)
    .set({ originalKey, webKey, thumbKey, status: "ready" })
    .where(eq(schema.coverArts.id, row.id));
  return row.id;
}

const products = await db
  .select()
  .from(schema.products)
  .where(eq(schema.products.storeId, store.id));
const agenda = products.find((p) => p.kind === "agenda");
if (!agenda) throw new Error("agenda demo não encontrada");
const [size] = await db
  .select()
  .from(schema.productSizes)
  .where(
    and(
      eq(schema.productSizes.productId, agenda.id),
      eq(schema.productSizes.label, "A5"),
    ),
  );
if (!size) throw new Error("tamanho A5 não encontrado");

const bear = await art("ursinho-rosa.png", "#f9c5d1", "#c3a6f0", 2400, 3200);
const sea = await art("mar.png", "#a5f3fc", "#2563eb", 2400, 3200);
const tiny = await art("pequena.png", "#fde68a", "#f97316", 700, 900);
const designIds: Record<string, string> = {};
for (const artId of [bear, sea, tiny]) {
  const [d] = await db
    .insert(schema.designs)
    .values({ storeId: store.id, productId: agenda.id, coverArtId: artId })
    .returning();
  if (d) designIds[artId] = d.id;
}

const item = (artId: string, name: string, quantity = 1) => ({
  productId: agenda.id,
  productSizeId: size.id,
  mode: "ready_design" as const,
  designId: designIds[artId],
  design: {
    background: {
      kind: "art" as const,
      artId,
      pixelSize: { width: 1, height: 1 },
    },
    textBoxes: agenda.defaultTextLayout.map((t) =>
      t.id === "nome" ? { ...t, text: name } : t,
    ),
    backCover: { kind: "same_as_front" as const },
  },
  optionIds: {},
  quantity,
});

const people = [
  [
    "Ana Clara",
    "(11) 98888-1001",
    [item(bear, "Ana Clara", 2), item(sea, "Ana Clara")],
  ],
  ["Beatriz Souza", "(21) 97777-2002", [item(sea, "Bia")]],
  ["Carla Mendes", "(31) 96666-3003", [item(tiny, "Carla")]],
  ["Daniela Lima", "(41) 95555-4004", [item(bear, "Dani", 30)]],
] as const;

const created: string[] = [];
for (const [i, [name, phone, items]] of people.entries()) {
  const { result, jobs } = await placeOrder(
    { storeSlug: SLUG, customerName: name, customerWhatsapp: phone, items },
    { ip: `10.0.0.${i + 1}`, appUrl: APP_URL },
  );
  await dispatchJobs(jobs);
  if (!result.ok) throw new Error(`${name}: ${result.message}`);
  created.push(result.orderId);
  console.log(
    `pedido #${result.orderNumber} (${result.status}) ${APP_URL}/pedido/${result.trackingToken}`,
  );
}
const first = created[0];
if (first)
  await changeOrderStatus({
    storeId: store.id,
    orderId: first,
    to: "approved",
    actorUserId: store.ownerUserId,
  });
console.log("pedidos demo criados; rode o worker para miniaturas e PDF");
process.exit(0);
