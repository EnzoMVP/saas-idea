// Dados de demonstração: loja "Ana Papelaria" (desenvolvimento) com uma agenda e um caderno.
// Uso: pnpm db:seed (idempotente: apaga e recria a loja demo).
// A loja de demonstração da landing (§4.8) usa o mesmo seed com outra loja: SEED_STORE_SLUG, SEED_STORE_NAME e
// SEED_OWNER_ID (ver `pnpm demo:capricha`).
import { DEFAULT_SPEC } from "@capaki/print-engine";
import { deletePrefix, keys } from "@capaki/storage";
import { eq } from "drizzle-orm";
import { getSystemDb } from "./client";
import {
  materials,
  optionGroups,
  options,
  productSizes,
  products,
  stores,
  themes,
} from "./schema";

export const DEMO_STORE_SLUG =
  process.env.SEED_STORE_SLUG?.trim() || "ana-papelaria";
export const DEMO_OWNER_USER_ID =
  process.env.SEED_OWNER_ID?.trim() || "demo-user";
const DEMO_STORE_NAME = process.env.SEED_STORE_NAME?.trim() || "Ana Papelaria";
/** Loja da Capricha (landing, §4.8): ganha também um planner e temas da marca. */
const SHOWCASE = DEMO_STORE_SLUG !== "ana-papelaria";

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
    name: DEMO_STORE_NAME,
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

const planner = SHOWCASE
  ? (
      await db
        .insert(products)
        .values({
          storeId,
          name: "Planner semanal",
          kind: "planner",
          position: 2,
          defaultTextLayout: [
            {
              id: "nome",
              text: "Seu nome",
              fontId: "platform:great-vibes",
              colorHex: "#3b2f2f",
              fontSize: 16,
              x: 30,
              y: 150,
              width: 115,
              align: "center",
            },
          ],
        })
        .returning()
    )[0]
  : undefined;
if (planner)
  await db.insert(productSizes).values({
    storeId,
    productId: planner.id,
    label: "A5",
    presetKey: "a5",
    printSpec: {
      ...DEFAULT_SPEC,
      trimWidth: 155,
      trimHeight: 215,
      coverType: "hard_wrap",
    },
    priceCents: 5500,
    isDefault: true,
    position: 0,
  });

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

for (const product of planner
  ? [agenda, caderno, planner]
  : [agenda, caderno]) {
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
  // Acessórios (só na agenda): aparecem no 3D e podem ser tirados pela cliente ("Sem elástico").
  if (product.kind === "agenda") {
    const [elastic, bookmark] = await db
      .insert(optionGroups)
      .values([
        {
          storeId,
          productId: product.id,
          name: "Elástico",
          kind: "elastic",
          position: 4,
        },
        {
          storeId,
          productId: product.id,
          name: "Marca-página",
          kind: "bookmark",
          position: 5,
        },
      ])
      .returning();
    if (!elastic || !bookmark) throw new Error("falha ao criar acessórios");
    const elastics = await db
      .insert(options)
      .values([
        {
          storeId,
          groupId: elastic.id,
          name: "Rosa",
          colorHex: "#e0559a",
          position: 0,
        },
        {
          storeId,
          groupId: elastic.id,
          name: "Preto",
          colorHex: "#1f1f1f",
          position: 1,
        },
      ])
      .returning();
    const bookmarks = await db
      .insert(options)
      .values([
        {
          storeId,
          groupId: bookmark.id,
          name: "Rosa",
          colorHex: "#e8a0b4",
          position: 0,
        },
        {
          storeId,
          groupId: bookmark.id,
          name: "Dourado",
          colorHex: "#c9a227",
          position: 1,
        },
      ])
      .returning();
    defaults.push([elastic, elastics], [bookmark, bookmarks]);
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

await db.insert(themes).values(
  SHOWCASE
    ? [
        { storeId, name: "Capricha", position: 0 },
        { storeId, name: "Listras", position: 1 },
        { storeId, name: "Bolinhas", position: 2 },
      ]
    : [
        { storeId, name: "Ursinhos", position: 0 },
        { storeId, name: "Flores", position: 1 },
        { storeId, name: "Escritório", position: 2 },
      ],
);

// "Meus materiais" com o que os produtos demo usam: sem isso o primeiro uso fica parado em "Seus materiais"
// e "Novo produto" pede para cadastrar materiais, mesmo com produtos no ar.
await db.insert(materials).values([
  {
    storeId,
    kind: "size",
    name: "A5",
    size: { presetKey: "a5", trimWidth: 155, trimHeight: 215 },
    position: 0,
  },
  {
    storeId,
    kind: "size",
    name: "A6",
    size: { presetKey: "a6", trimWidth: 112, trimHeight: 153 },
    position: 1,
  },
  {
    storeId,
    kind: "size",
    name: "Universitário",
    size: { presetKey: "universitario", trimWidth: 207, trimHeight: 280 },
    position: 2,
  },
  {
    storeId,
    kind: "cover_type",
    name: "Capa dura com dobra",
    coverType: "hard_wrap",
    position: 0,
  },
  {
    storeId,
    kind: "cover_type",
    name: "Capa dura rente",
    coverType: "hard_flush",
    position: 1,
  },
  {
    storeId,
    kind: "cover_type",
    name: "Capa mole (flexível)",
    coverType: "flexible",
    position: 2,
  },
  {
    storeId,
    kind: "wire",
    name: 'Wire-o 1"',
    wire: {
      style: "wire_o",
      diameterMm: 25.4,
      pitchPerInch: 2,
      bindingZoneMm: DEFAULT_SPEC.bindingZone,
    },
    colors: [
      { name: "Dourado", hex: "#c9a227" },
      { name: "Prata", hex: "#c0c0c0" },
      { name: "Rosa", hex: "#e8a0b4" },
      { name: "Preto", hex: "#1f1f1f" },
    ],
    position: 0,
  },
  {
    storeId,
    kind: "elastic",
    name: "Elástico",
    colors: [
      { name: "Rosa", hex: "#e0559a" },
      { name: "Preto", hex: "#1f1f1f" },
    ],
    position: 0,
  },
  {
    storeId,
    kind: "bookmark",
    name: "Marca-página de fita",
    colors: [
      { name: "Rosa", hex: "#e8a0b4" },
      { name: "Dourado", hex: "#c9a227" },
    ],
    position: 0,
  },
  {
    storeId,
    kind: "interior",
    name: "Floral",
    interiorLayout: "weekly",
    position: 0,
  },
  {
    storeId,
    kind: "interior",
    name: "Minimalista",
    interiorLayout: "weekly",
    position: 1,
  },
  {
    storeId,
    kind: "interior",
    name: "Pautado simples",
    interiorLayout: "undated",
    position: 2,
  },
]);

console.log(`loja demo criada: /${DEMO_STORE_SLUG} (store_id ${storeId})`);
process.exit(0);
