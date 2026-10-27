// Dados de demonstração para desenvolvimento: loja "Ana Papelaria" com uma agenda e um caderno.
// Uso: pnpm db:seed (idempotente: apaga e recria a loja demo).
import { DEFAULT_SPEC } from "@capaki/print-engine";
import { deletePrefix, keys } from "@capaki/storage";
import { eq } from "drizzle-orm";
import { getSystemDb } from "./client";
import {
  optionGroups,
  options,
  productSizes,
  products,
  stores,
  themes,
} from "./schema";

export const DEMO_STORE_SLUG = "ana-papelaria";
export const DEMO_OWNER_USER_ID = "demo-user";

const db = getSystemDb();

// Apagar loja apaga também os arquivos dela (o banco só cascateia as linhas). Sem armazenamento: segue.
const [old] = await db
  .select({ id: stores.id })
  .from(stores)
  .where(eq(stores.slug, DEMO_STORE_SLUG));
if (old)
  await deletePrefix(`${keys.storePrefix(old.id)}/`).catch((err) =>
    console.warn("arquivos da loja demo antiga não apagados:", err.message),
  );
await db.delete(stores).where(eq(stores.slug, DEMO_STORE_SLUG));

const [store] = await db
  .insert(stores)
  .values({
    ownerUserId: DEMO_OWNER_USER_ID,
    slug: DEMO_STORE_SLUG,
    name: "Ana Papelaria",
    whatsapp: "5511999998888",
    creditBalance: 100,
  })
  .returning();
if (!store) throw new Error("falha ao criar loja demo");
const storeId = store.id;

const [agenda, caderno] = await db
  .insert(products)
  .values([
    {
      storeId,
      name: "Agenda 2027",
      kind: "agenda",
      position: 0,
      defaultTextLayout: [
        {
          id: "nome",
          text: "Seu nome",
          fontId: "platform:great-vibes",
          colorHex: "#3b2f2f",
          fontSize: 14,
          x: 30,
          y: 150,
          width: 110,
          align: "center",
        },
        {
          id: "ano",
          text: "2027",
          fontId: "platform:poppins",
          colorHex: "#3b2f2f",
          fontSize: 8,
          x: 60,
          y: 175,
          width: 50,
          align: "center",
        },
      ],
    },
    { storeId, name: "Caderno", kind: "caderno", position: 1 },
  ])
  .returning();
if (!agenda || !caderno) throw new Error("falha ao criar produtos demo");

await db.insert(productSizes).values([
  {
    storeId,
    productId: agenda.id,
    label: "A5",
    presetKey: "a5",
    printSpec: {
      ...DEFAULT_SPEC,
      trimWidth: 155,
      trimHeight: 215,
      coverType: "hard_wrap",
    },
    priceCents: 6000,
    isDefault: true,
    position: 0,
  },
  {
    storeId,
    productId: agenda.id,
    label: "A6",
    presetKey: "a6",
    printSpec: {
      ...DEFAULT_SPEC,
      trimWidth: 112,
      trimHeight: 153,
      coverType: "flexible",
    },
    priceCents: 4500,
    position: 1,
  },
  {
    storeId,
    productId: caderno.id,
    label: "Universitário",
    presetKey: "universitario",
    printSpec: {
      ...DEFAULT_SPEC,
      trimWidth: 207,
      trimHeight: 280,
      coverType: "hard_flush",
      sheet: "A3",
    },
    priceCents: 7000,
    isDefault: true,
    position: 0,
  },
]);

for (const product of [agenda, caderno]) {
  const [wire, back, interior, calendar] = await db
    .insert(optionGroups)
    .values([
      {
        storeId,
        productId: product.id,
        name: "Cor do arame",
        kind: "wire",
        position: 0,
      },
      {
        storeId,
        productId: product.id,
        name: "Contracapa",
        kind: "back_cover",
        position: 1,
      },
      {
        storeId,
        productId: product.id,
        name: "Miolo",
        kind: "interior",
        position: 2,
      },
      ...(product.kind === "agenda"
        ? [
            {
              storeId,
              productId: product.id,
              name: "Calendário",
              kind: "info" as const,
              position: 3,
            },
          ]
        : []),
    ])
    .returning();
  if (!wire || !back || !interior) throw new Error("falha ao criar grupos");

  const wires = await db
    .insert(options)
    .values([
      {
        storeId,
        groupId: wire.id,
        name: "Dourado",
        colorHex: "#c9a227",
        position: 0,
      },
      {
        storeId,
        groupId: wire.id,
        name: "Prata",
        colorHex: "#c0c0c0",
        position: 1,
      },
      {
        storeId,
        groupId: wire.id,
        name: "Rosa",
        colorHex: "#e8a0b4",
        position: 2,
      },
      {
        storeId,
        groupId: wire.id,
        name: "Preto",
        colorHex: "#1f1f1f",
        position: 3,
      },
    ])
    .returning();
  const backs = await db
    .insert(options)
    .values([
      {
        storeId,
        groupId: back.id,
        name: "Igual à capa",
        backCover: { kind: "same_as_front" },
        position: 0,
      },
      {
        storeId,
        groupId: back.id,
        name: "Rosa clarinho",
        backCover: { kind: "solid", colorHex: "#f6dfe4" },
        position: 1,
      },
      {
        storeId,
        groupId: back.id,
        name: "Bege",
        backCover: { kind: "solid", colorHex: "#efe6d8" },
        position: 2,
      },
    ])
    .returning();
  const interiors = await db
    .insert(options)
    .values([
      { storeId, groupId: interior.id, name: "Floral", position: 0 },
      { storeId, groupId: interior.id, name: "Minimalista", position: 1 },
      { storeId, groupId: interior.id, name: "Pautado simples", position: 2 },
    ])
    .returning();

  const defaults: [typeof wire, typeof wires][] = [
    [wire, wires],
    [back, backs],
    [interior, interiors],
  ];
  if (calendar) {
    const cals = await db
      .insert(options)
      .values([
        { storeId, groupId: calendar.id, name: "Semanal", position: 0 },
        { storeId, groupId: calendar.id, name: "Diário", position: 1 },
      ])
      .returning();
    defaults.push([calendar, cals]);
  }
  for (const [group, opts] of defaults) {
    const first = opts[0];
    if (first)
      await db
        .update(optionGroups)
        .set({ defaultOptionId: first.id })
        .where(eq(optionGroups.id, group.id));
  }
}

await db.insert(themes).values([
  { storeId, name: "Ursinhos", position: 0 },
  { storeId, name: "Flores", position: 1 },
  { storeId, name: "Escritório", position: 2 },
]);

console.log(`loja demo criada: /${DEMO_STORE_SLUG} (store_id ${storeId})`);
process.exit(0);
