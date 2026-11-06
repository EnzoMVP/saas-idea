// Só desenvolvimento: enche a loja de teste (login teste@capaki.dev) com materiais, produtos montados a partir
// deles, capas por tema, contracapas, modelos prontos com layout próprio, créditos e pedidos em vários estados.
// Uso (na raiz, com o worker rodando para miniaturas e PDF):
//   pnpm --filter @capaki/worker seed:test-store
// Variável SEED_SLUG troca a loja (padrão loja-teste). Roda uma vez por loja.
import { getSystemDb, schema } from "@capaki/db";
import { normalizeWhatsapp } from "@capaki/domain";
import {
  adjustCredits,
  changeOrderStatus,
  dispatchJobs,
  placeOrder,
} from "@capaki/orders";
import { ensureBucket, keys, putObject } from "@capaki/storage";
import { and, asc, eq, inArray, like, sql } from "drizzle-orm";
import sharp from "sharp";
import {
  buildProductFromMaterials,
  type Material,
} from "../../web/src/lib/panel/materials";

if (process.env.NODE_ENV === "production")
  throw new Error("seed-test-store só em desenvolvimento");

const SLUG = process.env.SEED_SLUG || "loja-teste";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const PREFIX = "seed-"; // prefixo dos arquivos de capa criados aqui

const db = getSystemDb();
await ensureBucket();
const [store] = await db
  .select()
  .from(schema.stores)
  .where(eq(schema.stores.slug, SLUG));
if (!store) throw new Error(`loja ${SLUG} não existe`);
const storeId = store.id;
const ownerUserId = store.ownerUserId;

// ── Catálogo uma vez só; pedidos que já existem (mesmo WhatsApp) são pulados ──
const SEED_PRODUCTS = ["Agenda 2027", "Caderno Espiral", "Planner Mensal"];
const already = await db
  .select({ id: schema.products.id })
  .from(schema.products)
  .where(
    and(
      eq(schema.products.storeId, storeId),
      inArray(schema.products.name, SEED_PRODUCTS),
    ),
  );
const catalogDone = already.length > 0;

type Box = (typeof schema.products.$inferInsert)["defaultTextLayout"];

const nameBox = (over: Partial<NonNullable<Box>[number]> = {}) => ({
  id: "nome",
  text: "Seu nome",
  fontId: "platform:great-vibes",
  colorHex: "#3b2f2f",
  fontSize: 16,
  x: 20,
  y: 150,
  width: 115,
  align: "center" as const,
  ...over,
});

// ── Artes (SVG → PNG/WebP) ─────────────────────────────────────────────────────
let seed = 11;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] as T;

const W = 600;
const H = 800;
const svg = (bg1: string, bg2: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${body}</svg>`;

function flower(x: number, y: number, r: number, c: string): string {
  const petals = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return `<circle cx="${x + Math.cos(a) * r}" cy="${y + Math.sin(a) * r}" r="${r * 0.75}" fill="${c}"/>`;
  }).join("");
  return `<g opacity=".9">${petals}<circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="#ffd166"/></g>`;
}

function star(x: number, y: number, r: number, c: string): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`;
  }).join(" ");
  return `<polygon points="${pts}" fill="${c}"/>`;
}

async function seedCatalog() {
  const COVER_THEMES: [string, (i: number) => string][] = [
    [
      "Flores",
      (i) => {
        const [a, b] = pick([
          ["#fde2e4", "#fad2e1"],
          ["#fff1e6", "#e2ece9"],
          ["#f8edeb", "#fcd5ce"],
        ]);
        let body = "";
        for (let k = 0; k < 12 + i; k++)
          body += flower(
            rnd() * W,
            rnd() * (H - 220),
            18 + rnd() * 30,
            pick(["#ffafcc", "#cdb4db", "#ffc8dd", "#bde0fe", "#ffffff"]),
          );
        return svg(a, b, body);
      },
    ],
    [
      "Céu e estrelas",
      (i) => {
        const [a, b] = pick([
          ["#1e1b4b", "#4338ca"],
          ["#0f172a", "#1e3a8a"],
          ["#312e81", "#7c3aed"],
        ]);
        let body = `<circle cx="${420 - i * 20}" cy="160" r="70" fill="#fef3c7"/><circle cx="${450 - i * 20}" cy="140" r="62" fill="${a}"/>`;
        for (let k = 0; k < 40; k++)
          body += star(
            rnd() * W,
            rnd() * (H - 220),
            4 + rnd() * 10,
            pick(["#fef3c7", "#ffffff", "#c7d2fe"]),
          );
        return svg(a, b, body);
      },
    ],
    [
      "Minimalista",
      (i) => {
        const [a, b, c] = pick([
          ["#f5f0e8", "#ede4d3", "#c9a227"],
          ["#eef2f3", "#dfe6e9", "#2d3436"],
          ["#fdf6f0", "#f3e1d6", "#b5838d"],
        ]);
        let body = "";
        for (let k = 0; k < 3 + (i % 3); k++)
          body += `<circle cx="${rnd() * W}" cy="${rnd() * 500}" r="${60 + rnd() * 120}" fill="none" stroke="${c}" stroke-width="${2 + rnd() * 4}" opacity=".7"/>`;
        body += `<rect x="0" y="${520 + i * 10}" width="${W}" height="6" fill="${c}" opacity=".5"/>`;
        return svg(a, b, body);
      },
    ],
  ];

  const BACK_ARTS: [string, string][] = [
    [
      "poa-rosa",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><pattern id="p" width="60" height="60" patternUnits="userSpaceOnUse"><circle cx="30" cy="30" r="9" fill="#fff"/></pattern></defs><rect width="100%" height="100%" fill="#f4b6c8"/><rect width="100%" height="100%" fill="url(#p)"/></svg>`,
    ],
    [
      "listras-azuis",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="40" height="80" fill="#9cc3e6"/></pattern></defs><rect width="100%" height="100%" fill="#ffffff"/><rect width="100%" height="100%" fill="url(#p)"/></svg>`,
    ],
    [
      "xadrez-bege",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><pattern id="p" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="50" height="100" fill="#d6c7a8" opacity=".5"/><rect width="100" height="50" fill="#d6c7a8" opacity=".5"/></pattern></defs><rect width="100%" height="100%" fill="#f5f0e8"/><rect width="100%" height="100%" fill="url(#p)"/></svg>`,
    ],
  ];

  const raster = (s: string, width: number, format: "png" | "webp") =>
    sharp(Buffer.from(s), { density: 300 })
      .resize({ width })
      .toFormat(format)
      .toBuffer();

  async function saveArt(
    fileName: string,
    image: string,
    usage: "cover" | "back",
  ): Promise<string> {
    const id = crypto.randomUUID();
    const originalKey = keys.artOriginal(storeId, id, "png");
    const webKey = keys.artWeb(storeId, id);
    const thumbKey = keys.artThumb(storeId, id);
    await putObject(originalKey, await raster(image, 2400, "png"), "image/png");
    await putObject(webKey, await raster(image, 1200, "webp"), "image/webp");
    await putObject(thumbKey, await raster(image, 400, "webp"), "image/webp");
    await db.insert(schema.coverArts).values({
      id,
      storeId,
      usage,
      fileName,
      status: "ready",
      pixelWidth: 2400,
      pixelHeight: 3200,
      originalKey,
      webKey,
      thumbKey,
    });
    return id;
  }

  const themes = await db
    .select()
    .from(schema.themes)
    .where(eq(schema.themes.storeId, storeId));
  const coverIds: Record<string, string[]> = {};
  for (const [ti, [themeName, draw]] of COVER_THEMES.entries()) {
    let theme = themes.find((t) => t.name === themeName);
    if (!theme) {
      [theme] = await db
        .insert(schema.themes)
        .values({ storeId, name: themeName, position: 10 + ti })
        .returning();
    }
    if (!theme) throw new Error("tema");
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const slug = themeName
        .normalize("NFD")
        .replace(/[^a-zA-Z ]/g, "")
        .toLowerCase()
        .replace(/ +/g, "-");
      const id = await saveArt(
        `${PREFIX}${slug}-${i + 1}.png`,
        draw(i),
        "cover",
      );
      await db
        .insert(schema.coverArtThemes)
        .values({ storeId, coverArtId: id, themeId: theme.id });
      ids.push(id);
    }
    coverIds[themeName] = ids;
  }
  const backIds: Record<string, string> = {};
  for (const [name, image] of BACK_ARTS)
    backIds[name] = await saveArt(`${PREFIX}${name}.png`, image, "back");
  console.log("capas e contracapas criadas");

  // ── Materiais ──────────────────────────────────────────────────────────────────
  type MaterialRow = Omit<typeof schema.materials.$inferInsert, "storeId">;
  const materialRows: MaterialRow[] = [
    {
      kind: "size",
      name: "A5",
      size: { presetKey: "a5", trimWidth: 155, trimHeight: 215 },
    },
    {
      kind: "size",
      name: "A6",
      size: { presetKey: "a6", trimWidth: 112, trimHeight: 153 },
    },
    {
      kind: "size",
      name: "Colegial",
      size: { presetKey: "colegial", trimWidth: 177, trimHeight: 245 },
    },
    { kind: "cover_type", name: "Capa dura", coverType: "hard_wrap" },
    { kind: "cover_type", name: "Capa mole", coverType: "flexible" },
    {
      kind: "wire",
      name: "Arame wire-o",
      wire: {
        style: "wire_o",
        diameterMm: 25.4,
        pitchPerInch: 2,
        bindingZoneMm: 15,
      },
      colors: [
        { name: "Dourado", hex: "#c9a227" },
        { name: "Prata", hex: "#c0c0c0" },
        { name: "Rosê", hex: "#d8a1a4" },
        { name: "Preto", hex: "#1f1f1f" },
        { name: "Lilás", hex: "#b9a3d6" },
      ],
    },
    {
      kind: "wire",
      name: "Espiral",
      wire: {
        style: "spiral",
        diameterMm: 12.7,
        pitchPerInch: 4,
        bindingZoneMm: 12,
      },
      colors: [
        { name: "Branco", hex: "#f5f5f5" },
        { name: "Preto", hex: "#1f1f1f" },
        { name: "Rosa", hex: "#f2a7c3" },
        { name: "Azul", hex: "#4a78c2" },
      ],
    },
    {
      kind: "envelope",
      name: "Envelope canguru",
      colors: [
        { name: "Transparente", hex: "#e6f0f4" },
        { name: "Rosa", hex: "#f4b6c8" },
        { name: "Lilás", hex: "#c7b3e0" },
      ],
    },
    {
      kind: "bookmark",
      name: "Marca-página de fita",
      colors: [
        { name: "Rosa", hex: "#f2a7c3" },
        { name: "Vermelho", hex: "#c8102e" },
        { name: "Dourado", hex: "#c9a227" },
        { name: "Azul marinho", hex: "#1f3a68" },
      ],
    },
    {
      kind: "elastic",
      name: "Elástico",
      colors: [
        { name: "Preto", hex: "#1f1f1f" },
        { name: "Rosa", hex: "#f2a7c3" },
        { name: "Nude", hex: "#e3c4a8" },
      ],
    },
    { kind: "interior", name: "Datado 2027 (1 dia por página)" },
    { kind: "interior", name: "Semanal 2027" },
    { kind: "interior", name: "Pautado" },
    { kind: "interior", name: "Quadriculado" },
    { kind: "interior", name: "Pontilhado" },
    { kind: "interior", name: "Planner mensal" },
  ];
  const inserted = await db
    .insert(schema.materials)
    .values(materialRows.map((m, position) => ({ ...m, storeId, position })))
    .returning();
  const materials: Material[] = inserted.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    colors: r.colors,
    size: r.size,
    wire: r.wire,
    coverType: r.coverType,
    imageKey: r.imageKey,
    imageUrl: null,
    interiorLayout: r.interiorLayout,
    themeId: r.themeId,
  }));
  const mat = (name: string) => {
    const m = materials.find((x) => x.name === name);
    if (!m) throw new Error(`material ${name}`);
    return m;
  };
  const allColors = (name: string) => ({
    materialId: mat(name).id,
    colors: mat(name).colors.map((c) => c.name),
  });
  console.log(`${materials.length} materiais criados`);

  // ── Produtos a partir dos materiais ────────────────────────────────────────────
  type ExtraGroup = {
    name: string;
    kind: "back_cover" | "info";
    options: {
      name: string;
      backCover?:
        | { kind: "same_as_front" }
        | { kind: "solid"; colorHex: string }
        | {
            kind: "art";
            artId: string;
            pixelSize: { width: number; height: number };
          };
    }[];
  };
  const backArt = (name: string) => ({
    kind: "art" as const,
    artId: backIds[name] as string,
    pixelSize: { width: 2400, height: 3200 },
  });

  async function createProduct(p: {
    name: string;
    kind: "agenda" | "caderno" | "planner";
    description: string;
    position: number;
    layout: NonNullable<Box>;
    sizes: { size: string; cover: string; priceCents: number }[];
    colored: { materialId: string; colors: string[] }[];
    interiors: string[];
    extra: ExtraGroup[];
  }): Promise<string> {
    const built = buildProductFromMaterials(materials, {
      sizes: p.sizes.map((s) => ({
        sizeId: mat(s.size).id,
        coverTypeId: mat(s.cover).id,
        priceCents: s.priceCents,
      })),
      colored: p.colored,
      interiorIds: p.interiors.map((n) => mat(n).id),
    });
    if (!built.ok) throw new Error(`${p.name}: ${built.error}`);
    const [product] = await db
      .insert(schema.products)
      .values({
        storeId,
        name: p.name,
        kind: p.kind,
        description: p.description,
        position: p.position,
        defaultTextLayout: p.layout,
      })
      .returning();
    if (!product) throw new Error("produto");
    for (const [position, size] of built.sizes.entries())
      await db.insert(schema.productSizes).values({
        storeId,
        productId: product.id,
        label: size.label,
        presetKey: size.presetKey,
        printSpec: size.spec,
        priceCents: size.priceCents,
        isDefault: position === 0,
        position,
      });
    const groups = [...built.groups, ...p.extra];
    for (const [position, group] of groups.entries()) {
      const [g] = await db
        .insert(schema.optionGroups)
        .values({
          storeId,
          productId: product.id,
          name: group.name,
          kind: group.kind,
          position,
        })
        .returning();
      if (!g) throw new Error("grupo");
      let first: string | null = null;
      for (const [index, o] of group.options.entries()) {
        const opt = o as {
          name: string;
          colorHex?: string | null;
          wire?: typeof schema.options.$inferInsert.wire;
          backCover?: ExtraGroup["options"][number]["backCover"];
        };
        const [row] = await db
          .insert(schema.options)
          .values({
            storeId,
            groupId: g.id,
            name: opt.name,
            colorHex: opt.colorHex ?? null,
            wire: group.kind === "wire" ? (opt.wire ?? null) : null,
            backCover:
              group.kind === "back_cover"
                ? (opt.backCover ?? { kind: "same_as_front" })
                : null,
            position: index,
          })
          .returning();
        first ??= row?.id ?? null;
      }
      await db
        .update(schema.optionGroups)
        .set({ defaultOptionId: first })
        .where(eq(schema.optionGroups.id, g.id));
    }
    return product.id;
  }

  const agendaId = await createProduct({
    name: "Agenda 2027",
    kind: "agenda",
    description: "Agenda personalizada com o seu nome, arame wire-o e fita.",
    position: 1,
    layout: [
      nameBox(),
      {
        id: "ano",
        text: "2027",
        fontId: "platform:playfair-display",
        colorHex: "#3b2f2f",
        fontSize: 11,
        x: 40,
        y: 172,
        width: 75,
        align: "center",
      },
    ],
    sizes: [
      { size: "A5", cover: "Capa dura", priceCents: 8990 },
      { size: "A5", cover: "Capa mole", priceCents: 6490 },
      { size: "A6", cover: "Capa dura", priceCents: 6990 },
    ],
    colored: [
      allColors("Arame wire-o"),
      allColors("Envelope canguru"),
      allColors("Marca-página de fita"),
      allColors("Elástico"),
    ],
    interiors: ["Datado 2027 (1 dia por página)", "Semanal 2027"],
    extra: [
      {
        name: "Contracapa",
        kind: "back_cover",
        options: [
          { name: "Igual à capa", backCover: { kind: "same_as_front" } },
          { name: "Poá rosa", backCover: backArt("poa-rosa") },
          { name: "Listras azuis", backCover: backArt("listras-azuis") },
          { name: "Branca", backCover: { kind: "solid", colorHex: "#ffffff" } },
        ],
      },
      {
        name: "Calendário",
        kind: "info",
        options: [{ name: "Com calendário 2027" }, { name: "Sem calendário" }],
      },
    ],
  });

  const cadernoId = await createProduct({
    name: "Caderno Espiral",
    kind: "caderno",
    description: "Caderno capa mole com espiral, ótimo para a escola.",
    position: 2,
    layout: [
      nameBox({
        fontId: "platform:fredoka",
        fontSize: 14,
        x: 25,
        y: 180,
        width: 127,
      }),
      {
        id: "materia",
        text: "Matéria",
        fontId: "platform:quicksand",
        colorHex: "#3b2f2f",
        fontSize: 9,
        x: 40,
        y: 198,
        width: 97,
        align: "center",
      },
    ],
    sizes: [
      { size: "Colegial", cover: "Capa mole", priceCents: 4990 },
      { size: "A5", cover: "Capa mole", priceCents: 3990 },
    ],
    colored: [allColors("Espiral"), allColors("Elástico")],
    interiors: ["Pautado", "Quadriculado", "Pontilhado"],
    extra: [
      {
        name: "Contracapa",
        kind: "back_cover",
        options: [
          { name: "Xadrez bege", backCover: backArt("xadrez-bege") },
          { name: "Igual à capa", backCover: { kind: "same_as_front" } },
        ],
      },
    ],
  });

  const plannerId = await createProduct({
    name: "Planner Mensal",
    kind: "planner",
    description: "Planner mensal A5 capa dura, sem datas.",
    position: 3,
    layout: [
      nameBox({ fontId: "platform:dancing-script", y: 160 }),
      {
        id: "frase",
        text: "Meu planner",
        fontId: "platform:montserrat",
        colorHex: "#3b2f2f",
        fontSize: 8,
        x: 30,
        y: 30,
        width: 95,
        align: "center",
      },
    ],
    sizes: [{ size: "A5", cover: "Capa dura", priceCents: 7990 }],
    colored: [
      {
        materialId: mat("Arame wire-o").id,
        colors: ["Dourado", "Prata", "Rosê"],
      },
      allColors("Marca-página de fita"),
    ],
    interiors: ["Planner mensal"],
    extra: [],
  });
  console.log(
    "3 produtos criados (Agenda 2027, Caderno Espiral, Planner Mensal)",
  );

  // ── Modelos prontos ────────────────────────────────────────────────────────────
  // Loja de teste: um modelo por capa × produto (na loja real a vendedora monta cada modelo).
  await db.execute(sql`
    insert into designs (store_id, product_id, cover_art_id)
    select a.store_id, p.id, a.id from cover_arts a join products p on p.store_id = a.store_id
    where a.store_id = ${storeId} and a.status = 'ready' and a.usage = 'cover' and p.active
  `);
  const seedDesigns = await db
    .select()
    .from(schema.designs)
    .where(eq(schema.designs.storeId, storeId));
  const designOf = (productId: string, artId: string) => {
    const d = seedDesigns.find(
      (x) => x.productId === productId && x.coverArtId === artId,
    );
    if (!d) throw new Error("modelo");
    return d;
  };
  const stars = coverIds["Céu e estrelas"] ?? [];
  const flowers = coverIds.Flores ?? [];
  const minimal = coverIds.Minimalista ?? [];
  // Céu e estrelas: texto claro no topo. Minimalista: nome grande, sem ano.
  const custom: [string, string, NonNullable<Box>][] = [];
  for (const id of stars.slice(0, 3))
    custom.push([
      agendaId,
      id,
      [
        nameBox({
          fontId: "platform:pacifico",
          colorHex: "#fef3c7",
          y: 40,
          fontSize: 15,
        }),
        {
          id: "ano",
          text: "2027",
          fontId: "platform:cinzel",
          colorHex: "#fef3c7",
          fontSize: 10,
          x: 40,
          y: 60,
          width: 75,
          align: "center",
        },
      ],
    ]);
  for (const id of minimal.slice(0, 3))
    custom.push([
      plannerId,
      id,
      [
        nameBox({
          fontId: "platform:cormorant",
          fontSize: 20,
          y: 120,
          colorHex: "#2d3436",
        }),
      ],
    ]);
  custom.push([
    cadernoId,
    flowers[0] as string,
    [
      nameBox({
        fontId: "platform:chewy",
        fontSize: 15,
        x: 25,
        y: 175,
        width: 127,
        plate: {
          enabled: true,
          colorHex: "#ffffff",
          opacity: 0.8,
          radius: 4,
          padding: 3,
        },
      }),
    ],
  ]);
  for (const [productId, artId, layout] of custom)
    await db
      .update(schema.designs)
      .set({ textLayout: layout })
      .where(eq(schema.designs.id, designOf(productId, artId).id));
  const featured: [string, string[]][] = [
    [agendaId, [stars[0], flowers[0], minimal[0]] as string[]],
    [cadernoId, [flowers[0], flowers[1]] as string[]],
    [plannerId, [minimal[0], minimal[1]] as string[]],
  ];
  for (const [productId, ids] of featured)
    for (const [position, artId] of ids.entries())
      await db
        .update(schema.designs)
        .set({ featuredPosition: position })
        .where(eq(schema.designs.id, designOf(productId, artId).id));
  console.log(
    `${custom.length} modelos com layout próprio; destaques marcados`,
  );

  // ── Créditos ───────────────────────────────────────────────────────────────────
  await adjustCredits(storeId, 40, "Créditos de teste", ownerUserId);

  return { agendaId, cadernoId, plannerId, coverIds };
}

/** Catálogo já criado por uma execução anterior. */
async function loadCatalog() {
  const prods = await db
    .select()
    .from(schema.products)
    .where(eq(schema.products.storeId, storeId));
  const idOf = (name: string) => {
    const p = prods.find((x) => x.name === name);
    if (!p) throw new Error(`produto ${name}`);
    return p.id;
  };
  const arts = await db
    .select({
      id: schema.coverArts.id,
      fileName: schema.coverArts.fileName,
      theme: schema.themes.name,
    })
    .from(schema.coverArts)
    .innerJoin(
      schema.coverArtThemes,
      eq(schema.coverArtThemes.coverArtId, schema.coverArts.id),
    )
    .innerJoin(
      schema.themes,
      eq(schema.themes.id, schema.coverArtThemes.themeId),
    )
    .where(
      and(
        eq(schema.coverArts.storeId, storeId),
        like(schema.coverArts.fileName, `${PREFIX}%`),
      ),
    )
    .orderBy(asc(schema.coverArts.fileName));
  const coverIds: Record<string, string[]> = {};
  for (const a of arts) {
    const list = coverIds[a.theme] ?? [];
    list.push(a.id);
    coverIds[a.theme] = list;
  }
  return {
    agendaId: idOf("Agenda 2027"),
    cadernoId: idOf("Caderno Espiral"),
    plannerId: idOf("Planner Mensal"),
    coverIds,
  };
}

const { agendaId, cadernoId, plannerId, coverIds } = catalogDone
  ? await loadCatalog()
  : await seedCatalog();
const stars = coverIds["Céu e estrelas"] ?? [];
const flowers = coverIds.Flores ?? [];
const minimal = coverIds.Minimalista ?? [];

// ── Imagens de miolo e envelopes estampados (aparecem no 3D) ───────────────────
// Roda também em lojas já semeadas: só age se nenhum material ainda tem imagem.
type Layout = NonNullable<typeof schema.materials.$inferInsert.interiorLayout>;
const INTERIOR_MEDIA: Record<string, { layout: Layout; accent: string }> = {
  "Datado 2027 (1 dia por página)": { layout: "one_day", accent: "#e79bb0" },
  "Datado floral (2 dias por página)": {
    layout: "two_days",
    accent: "#b48ac9",
  },
  "Semanal 2027": { layout: "weekly", accent: "#7fb3a8" },
  "Planner mensal": { layout: "monthly", accent: "#d9a35f" },
  Pautado: { layout: "undated", accent: "#7d9cc4" },
  Quadriculado: { layout: "undated", accent: "#7d9cc4" },
  Pontilhado: { layout: "undated", accent: "#7d9cc4" },
};
const DAYS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];

/** Página dupla do miolo (310 × 215 mm em 1 px = 1/8 mm). */
function interiorSpread(name: string, layout: Layout, accent: string): string {
  const PW = 1240;
  const PH = 1720;
  const page = (x0: number, side: 0 | 1): string => {
    let g = `<rect x="${x0}" y="0" width="${PW}" height="${PH}" fill="#fffdf8"/>`;
    const left = x0 + (side === 0 ? 110 : 150);
    const right = x0 + PW - (side === 0 ? 150 : 110);
    const lines = (top: number, bottom: number) => {
      let l = "";
      for (let y = top; y < bottom; y += 58)
        l += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="#c9d6e6" stroke-width="3"/>`;
      return l;
    };
    const title = (y: number, text: string) =>
      `<rect x="${left}" y="${y - 52}" width="${right - left}" height="72" rx="18" fill="${accent}" opacity=".25"/><text x="${left + 24}" y="${y}" font-family="Georgia, serif" font-size="46" fill="#4a3b3b">${text}</text>`;
    if (layout === "one_day") {
      g += title(170, `${DAYS[side * 1]} · ${4 + side} de janeiro`);
      g += lines(280, PH - 120);
    } else if (layout === "two_days") {
      for (const half of [0, 1]) {
        const top = 120 + half * 800;
        g += title(
          top + 50,
          `${DAYS[side * 2 + half]} · ${4 + side * 2 + half}/01`,
        );
        g += lines(top + 150, top + 740);
      }
      g += `<circle cx="${right - 60}" cy="${PH - 90}" r="34" fill="${accent}" opacity=".5"/>`;
    } else if (layout === "weekly") {
      const days = side === 0 ? DAYS.slice(0, 3) : DAYS.slice(3);
      const h = (PH - 240) / days.length;
      days.forEach((d, i) => {
        const top = 120 + i * h;
        g += `<rect x="${left}" y="${top}" width="${right - left}" height="${h - 30}" rx="16" fill="none" stroke="${accent}" stroke-width="4"/>`;
        g += `<text x="${left + 24}" y="${top + 60}" font-family="Georgia, serif" font-size="42" fill="#4a3b3b">${d}</text>`;
      });
    } else if (layout === "monthly") {
      g += title(170, side === 0 ? "Janeiro 2027" : "Metas do mês");
      if (side === 0) {
        const cw = (right - left) / 7;
        for (let r = 0; r < 6; r++)
          for (let c = 0; c < 7; c++)
            g += `<rect x="${left + c * cw}" y="${280 + r * 220}" width="${cw}" height="220" fill="none" stroke="#d6cfc4" stroke-width="3"/><text x="${left + c * cw + 14}" y="${280 + r * 220 + 44}" font-family="Arial" font-size="30" fill="#9a8f80">${(r * 7 + c + 1) % 31 || 31}</text>`;
      } else g += lines(280, PH - 120);
    } else if (name === "Quadriculado") {
      for (let x = left; x <= right; x += 50)
        g += `<line x1="${x}" y1="100" x2="${x}" y2="${PH - 100}" stroke="#d3deea" stroke-width="2"/>`;
      for (let y = 100; y <= PH - 100; y += 50)
        g += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="#d3deea" stroke-width="2"/>`;
    } else if (name === "Pontilhado") {
      for (let x = left; x <= right; x += 50)
        for (let y = 100; y <= PH - 100; y += 50)
          g += `<circle cx="${x}" cy="${y}" r="4" fill="#b9c6d6"/>`;
    } else g += lines(160, PH - 100);
    return g;
  };
  const shade = `<defs><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${2 * PW} ${PH}" width="${2 * PW}" height="${PH}">${shade}${page(0, 0)}${page(PW, 1)}<rect x="${PW - 90}" y="0" width="180" height="${PH}" fill="url(#s)"/></svg>`;
}

/** Frente do envelope estampado (3 × 2). */
function envelopeArt(kind: "bears" | "flowers" | "stars"): string {
  const W2 = 1500;
  const H2 = 1000;
  const bg = { bears: "#f3e1cf", flowers: "#fde2e4", stars: "#1e1b4b" }[kind];
  let body = "";
  for (let k = 0; k < 18; k++) {
    const x = rnd() * W2;
    const y = 120 + rnd() * (H2 - 160);
    if (kind === "bears")
      body += `<g opacity=".85"><circle cx="${x - 22}" cy="${y - 22}" r="14" fill="#b08968"/><circle cx="${x + 22}" cy="${y - 22}" r="14" fill="#b08968"/><circle cx="${x}" cy="${y}" r="32" fill="#c8a27a"/><circle cx="${x}" cy="${y + 8}" r="12" fill="#fff8f0"/></g>`;
    else if (kind === "flowers")
      body +=
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return `<circle cx="${x + Math.cos(a) * 26}" cy="${y + Math.sin(a) * 26}" r="20" fill="${pick(["#ffafcc", "#cdb4db", "#ffffff"])}"/>`;
        }).join("") + `<circle cx="${x}" cy="${y}" r="15" fill="#ffd166"/>`;
    else
      body += star(
        x,
        y,
        10 + rnd() * 16,
        pick(["#fef3c7", "#c7d2fe", "#ffffff"]),
      );
  }
  const band = kind === "stars" ? "#fef3c7" : "#ffffff";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W2} ${H2}" width="${W2}" height="${H2}"><rect width="100%" height="100%" fill="${bg}"/>${body}<rect x="0" y="0" width="${W2}" height="70" fill="${band}" opacity=".7"/></svg>`;
}

async function seedMedia() {
  const mats = await db
    .select()
    .from(schema.materials)
    .where(eq(schema.materials.storeId, storeId));
  if (mats.some((m) => m.imageKey)) return;
  const upload = async (image: string, width: number) => {
    const key = keys.materialImage(storeId, crypto.randomUUID(), "webp");
    const bytes = await sharp(Buffer.from(image), { density: 96 })
      .resize({ width })
      .webp({ quality: 85 })
      .toBuffer();
    await putObject(key, bytes, "image/webp");
    return key;
  };

  // Miolos: cada um ganha imagem e categoria; o "2 dias por página" é novo.
  let position = mats.filter((m) => m.kind === "interior").length;
  if (!mats.some((m) => m.name === "Datado floral (2 dias por página)")) {
    const [row] = await db
      .insert(schema.materials)
      .values({
        storeId,
        kind: "interior",
        name: "Datado floral (2 dias por página)",
        position: position++,
      })
      .returning();
    if (row) mats.push(row);
  }
  const interiorKeys = new Map<string, { key: string; layout: Layout }>();
  for (const m of mats.filter((x) => x.kind === "interior")) {
    const media = INTERIOR_MEDIA[m.name];
    if (!media) continue;
    const key = await upload(
      interiorSpread(m.name, media.layout, media.accent),
      2048,
    );
    interiorKeys.set(m.name, { key, layout: media.layout });
    await db
      .update(schema.materials)
      .set({ imageKey: key, interiorLayout: media.layout })
      .where(eq(schema.materials.id, m.id));
  }

  // Envelopes estampados por tema.
  const themes = await db
    .select()
    .from(schema.themes)
    .where(eq(schema.themes.storeId, storeId));
  const themeId = (name: string) =>
    themes.find((t) => t.name === name)?.id ?? null;
  const printed = [
    {
      name: "Envelope ursinhos",
      art: "bears" as const,
      theme: themeId("Urso"),
    },
    {
      name: "Envelope floral",
      art: "flowers" as const,
      theme: themeId("Flores"),
    },
    {
      name: "Envelope estrelas",
      art: "stars" as const,
      theme: themeId("Céu e estrelas"),
    },
  ];
  const envelopeKeys: ((typeof printed)[number] & { key: string })[] = [];
  for (const [i, p] of printed.entries()) {
    const key = await upload(envelopeArt(p.art), 1500);
    envelopeKeys.push({ ...p, key });
    await db.insert(schema.materials).values({
      storeId,
      kind: "envelope",
      name: p.name,
      imageKey: key,
      themeId: p.theme,
      position: 10 + i,
    });
  }

  // Produtos já criados: miolos ganham imagem e categoria; quem tem envelope ganha os estampados.
  const groups = await db
    .select()
    .from(schema.optionGroups)
    .where(eq(schema.optionGroups.storeId, storeId));
  const opts = await db
    .select()
    .from(schema.options)
    .where(eq(schema.options.storeId, storeId));
  for (const o of opts) {
    const media = interiorKeys.get(o.name);
    const g = groups.find((x) => x.id === o.groupId);
    if (media && g?.kind === "interior")
      await db
        .update(schema.options)
        .set({ spreadImageKey: media.key, interiorLayout: media.layout })
        .where(eq(schema.options.id, o.id));
  }
  for (const g of groups) {
    const count = opts.filter((o) => o.groupId === g.id).length;
    if (g.kind === "envelope")
      for (const [i, e] of envelopeKeys.entries())
        await db.insert(schema.options).values({
          storeId,
          groupId: g.id,
          name: e.name,
          colorHex: "#f7f7f7",
          patternImageKey: e.key,
          themeId: e.theme,
          position: count + i,
        });
    const floral = interiorKeys.get("Datado floral (2 dias por página)");
    if (
      g.kind === "interior" &&
      floral &&
      opts.some((o) => o.groupId === g.id && o.name.startsWith("Datado"))
    )
      await db.insert(schema.options).values({
        storeId,
        groupId: g.id,
        name: "Datado floral (2 dias por página)",
        spreadImageKey: floral.key,
        interiorLayout: floral.layout,
        position: count,
      });
  }
  console.log(
    `imagens: ${interiorKeys.size} miolos e ${envelopeKeys.length} envelopes estampados (3D)`,
  );
}
await seedMedia();

// Lido depois dos layouts próprios (o pedido de modelo pronto parte deles).
const designs = await db
  .select()
  .from(schema.designs)
  .where(eq(schema.designs.storeId, storeId));
const designOf = (productId: string, artId: string) => {
  const d = designs.find(
    (x) => x.productId === productId && x.coverArtId === artId,
  );
  if (!d) throw new Error("modelo");
  return d;
};

// ── Pedidos ────────────────────────────────────────────────────────────────────
const sizes = await db
  .select()
  .from(schema.productSizes)
  .where(eq(schema.productSizes.storeId, storeId));
const groups = await db
  .select()
  .from(schema.optionGroups)
  .where(eq(schema.optionGroups.storeId, storeId));
const opts = await db
  .select()
  .from(schema.options)
  .where(eq(schema.options.storeId, storeId));
const products = await db
  .select()
  .from(schema.products)
  .where(eq(schema.products.storeId, storeId));

function sizeOf(productId: string, label: string) {
  const s = sizes.find((x) => x.productId === productId && x.label === label);
  if (!s) throw new Error(`tamanho ${label}`);
  return s;
}
/** { "Arame wire-o": "Rosê", ... } → { groupId: optionId } */
function choose(productId: string, picks: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const [groupName, optionName] of Object.entries(picks)) {
    const g = groups.find(
      (x) => x.productId === productId && x.name === groupName,
    );
    const o = opts.find((x) => x.groupId === g?.id && x.name === optionName);
    if (!g || !o) throw new Error(`opção ${groupName}: ${optionName}`);
    out[g.id] = o.id;
  }
  return out;
}

/** Caixas no tamanho escolhido: escala o layout (feito para o padrão) pela largura de corte. */
function scaled(boxes: NonNullable<Box>, productId: string, label: string) {
  const def = sizes.find((x) => x.productId === productId && x.isDefault);
  const k =
    sizeOf(productId, label).printSpec.trimWidth /
    (def?.printSpec.trimWidth ?? 1);
  return boxes.map((b) => ({
    ...b,
    x: b.x * k,
    y: b.y * k,
    width: b.width * k,
    fontSize: b.fontSize * k,
  }));
}

function ready(
  productId: string,
  label: string,
  artId: string,
  texts: Record<string, string>,
  picks: Record<string, string>,
  quantity = 1,
) {
  const d = designOf(productId, artId);
  const product = products.find((p) => p.id === productId);
  const layout = d.textLayout ?? product?.defaultTextLayout ?? [];
  return {
    productId,
    productSizeId: sizeOf(productId, label).id,
    mode: "ready_design" as const,
    designId: d.id,
    design: {
      background: {
        kind: "art" as const,
        artId,
        pixelSize: { width: 2400, height: 3200 },
      },
      textBoxes: scaled(layout, productId, label).map((t) => ({
        ...t,
        text: texts[t.id] ?? t.text,
      })),
      backCover: { kind: "same_as_front" as const },
    },
    optionIds: choose(productId, picks),
    quantity,
  };
}

function diy(
  productId: string,
  label: string,
  background:
    | { kind: "art"; artId: string }
    | { kind: "solid"; colorHex: string },
  boxes: NonNullable<Box>,
  picks: Record<string, string>,
  quantity = 1,
) {
  return {
    productId,
    productSizeId: sizeOf(productId, label).id,
    mode: "diy" as const,
    design: {
      background:
        background.kind === "art"
          ? { ...background, pixelSize: { width: 2400, height: 3200 } }
          : background,
      textBoxes: boxes,
      backCover: { kind: "same_as_front" as const },
    },
    optionIds: choose(productId, picks),
    quantity,
  };
}

const A5D = "A5 · Capa dura";
const A5M = "A5 · Capa mole";
const A6D = "A6 · Capa dura";

type Item = ReturnType<typeof ready> | ReturnType<typeof diy>;
const people: {
  name: string;
  phone: string;
  items: Item[];
  to?: ("approved" | "in_production" | "delivered")[];
}[] = [
  {
    name: "Mariana Alves",
    phone: "(11) 98111-0001",
    items: [
      ready(
        agendaId,
        A5D,
        stars[0] as string,
        { nome: "Mariana" },
        {
          "Arame wire-o": "Dourado",
          Miolo: "Datado 2027 (1 dia por página)",
          "Envelope canguru": "Transparente",
          "Marca-página de fita": "Dourado",
          Elástico: "Preto",
          Contracapa: "Igual à capa",
          Calendário: "Com calendário 2027",
        },
      ),
    ],
  },
  {
    name: "Júlia Rocha",
    phone: "(21) 98222-0002",
    items: [
      ready(
        agendaId,
        A5M,
        flowers[2] as string,
        { nome: "Júlia Rocha", ano: "2027 ♡" },
        {
          "Arame wire-o": "Rosê",
          Miolo: "Semanal 2027",
          "Envelope canguru": "Rosa",
          "Marca-página de fita": "Rosa",
          Elástico: "Rosa",
          Contracapa: "Poá rosa",
        },
      ),
      ready(
        cadernoId,
        "Colegial",
        flowers[0] as string,
        { nome: "Júlia" },
        { Espiral: "Rosa", Miolo: "Pautado", Elástico: "Rosa" },
        2,
      ),
    ],
  },
  {
    name: "Fernanda Costa",
    phone: "(31) 98333-0003",
    items: [
      diy(
        agendaId,
        A5D,
        { kind: "solid", colorHex: "#1f3a68" },
        [
          nameBox({
            text: "Fernanda",
            fontId: "platform:lobster",
            colorHex: "#fef3c7",
            fontSize: 22,
            y: 95,
          }),
          {
            id: "frase",
            text: "Um dia de cada vez",
            fontId: "platform:quicksand",
            colorHex: "#fef3c7",
            fontSize: 9,
            x: 20,
            y: 120,
            width: 115,
            align: "center",
          },
        ],
        {
          "Arame wire-o": "Prata",
          Miolo: "Datado 2027 (1 dia por página)",
          "Marca-página de fita": "Azul marinho",
          Contracapa: "Branca",
          Calendário: "Sem calendário",
        },
      ),
    ],
  },
  {
    name: "Patrícia Nunes",
    phone: "(41) 98444-0004",
    to: ["approved"],
    items: [
      ready(
        plannerId,
        "A5",
        minimal[0] as string,
        { nome: "Patrícia" },
        { "Arame wire-o": "Dourado", "Marca-página de fita": "Vermelho" },
      ),
      ready(
        agendaId,
        A6D,
        minimal[1] as string,
        { nome: "Paty" },
        {
          "Arame wire-o": "Preto",
          Miolo: "Semanal 2027",
          Elástico: "Nude",
          Contracapa: "Listras azuis",
        },
      ),
    ],
  },
  {
    name: "Camila Ferreira",
    phone: "(51) 98555-0005",
    to: ["approved"],
    items: [
      diy(
        cadernoId,
        "A5",
        { kind: "art", artId: stars[4] as string },
        [
          nameBox({
            text: "Camila",
            fontId: "platform:baloo-2",
            colorHex: "#ffffff",
            fontSize: 18,
            y: 40,
          }),
          {
            id: "materia",
            text: "Matemática",
            fontId: "platform:dm-sans",
            colorHex: "#c7d2fe",
            fontSize: 10,
            x: 20,
            y: 60,
            width: 115,
            align: "center",
          },
        ],
        { Espiral: "Azul", Miolo: "Quadriculado", Elástico: "Preto" },
        3,
      ),
    ],
  },
  {
    name: "Renata Dias",
    phone: "(61) 98666-0006",
    to: ["approved", "in_production"],
    items: [
      ready(
        agendaId,
        A5D,
        stars[1] as string,
        { nome: "Renata", ano: "2027" },
        {
          "Arame wire-o": "Lilás",
          Miolo: "Semanal 2027",
          "Envelope canguru": "Lilás",
          "Marca-página de fita": "Dourado",
          Elástico: "Preto",
          Contracapa: "Igual à capa",
        },
      ),
    ],
  },
  {
    name: "Luciana Prado",
    phone: "(71) 98777-0007",
    to: ["approved", "in_production"],
    items: [
      ready(
        plannerId,
        "A5",
        minimal[2] as string,
        { nome: "Luciana" },
        { "Arame wire-o": "Rosê", "Marca-página de fita": "Rosa" },
        5,
      ),
    ],
  },
  {
    name: "Beatriz Lopes",
    phone: "(81) 98888-0008",
    to: ["approved", "in_production", "delivered"],
    items: [
      ready(
        cadernoId,
        "Colegial",
        flowers[1] as string,
        { nome: "Bia", materia: "História" },
        { Espiral: "Branco", Miolo: "Pontilhado", Elástico: "Nude" },
      ),
    ],
  },
];

const placed = new Set(
  (
    await db
      .select({ w: schema.orders.customerWhatsapp })
      .from(schema.orders)
      .where(eq(schema.orders.storeId, storeId))
  ).map((r) => r.w),
);
for (const [i, p] of people.entries()) {
  if (placed.has(normalizeWhatsapp(p.phone))) continue;
  const { result, jobs } = await placeOrder(
    {
      storeSlug: SLUG,
      customerName: p.name,
      customerWhatsapp: p.phone,
      items: p.items,
    },
    { ip: `10.1.0.${i + 1}`, appUrl: APP_URL },
  );
  await dispatchJobs(jobs);
  if (!result.ok) throw new Error(`${p.name}: ${result.message}`);
  for (const to of p.to ?? [])
    await changeOrderStatus({
      storeId,
      orderId: result.orderId,
      to,
      actorUserId: ownerUserId,
    });
  console.log(
    `pedido #${result.orderNumber} ${p.name} → ${p.to?.at(-1) ?? result.status}`,
  );
}
console.log(`pronto: ${APP_URL}/${SLUG} e ${APP_URL}/painel`);
process.exit(0);
