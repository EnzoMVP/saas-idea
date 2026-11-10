// DEV ONLY — capas falsas para testar a loja pública localmente (o seed do banco não cria capas).
// Desenha SVGs (ursinhos, flores, escritório) e converte com o sharp do worker para os formatos que a rota /m
// serve (original PNG 2400×3200, web/miniatura .webp; SVG nunca é servido), sobe no bucket, cria cover_arts +
// designs (alguns em destaque),
// avatar e banner da loja demo, um slug antigo com redirecionamento e uma loja suspensa.
//
// Uso (na raiz, depois de `pnpm db:seed`):
//   DATABASE_URL=postgres://app:app@localhost:5432/w_store S3_BUCKET=capaki-store \
//     pnpm --filter @capaki/db exec tsx ../../apps/web/src/lib/storefront/dev-seed.mts
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { getSystemDb, schema } from "@capaki/db";
import { ensureBucket, keys, putObject } from "@capaki/storage";
import { and, eq, inArray } from "drizzle-orm";

// sharp é dependência do worker (o web não precisa dele nem dos tipos dele).
interface SharpChain {
  resize(o: { width: number }): SharpChain;
  toFormat(f: "png" | "webp"): SharpChain;
  toBuffer(): Promise<Buffer>;
}
const sharp = createRequire(
  new URL("../../../../worker/package.json", import.meta.url),
)("sharp") as (input: Buffer, o: { density: number }) => SharpChain;

const raster = (svg: string, width: number, format: "png" | "webp") =>
  sharp(Buffer.from(svg), { density: 300 })
    .resize({ width })
    .toFormat(format)
    .toBuffer();

// Com SEED_STORE_SLUG (loja de demonstração da landing, §4.8): só as capas, os modelos, a foto e o banner dessa
// loja (sem slug antigo nem loja suspensa). Aí também roda em produção: é a vitrine pública da Capricha.
const SLUG = process.env.SEED_STORE_SLUG?.trim() || "ana-papelaria";
/** Loja de demonstração da landing: ícone da Capricha como foto e nada de dados de teste extras. */
const SHOWCASE = SLUG !== "ana-papelaria";
const PER_THEME = 10;
const W = 600;
const H = 800;

if (process.env.NODE_ENV === "production" && !SHOWCASE)
  throw new Error("dev-seed só em desenvolvimento");

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const pick = <T,>(xs: readonly T[]): T =>
  xs[Math.floor(rnd() * xs.length)] as T;

const PALETTES = [
  ["#fde2e4", "#fad2e1", "#e2ece9", "#bee1e6", "#cddafd"],
  ["#fff1e6", "#fde2e4", "#f0efeb", "#dfe7fd", "#e2ece9"],
  ["#f8edeb", "#fcd5ce", "#fec5bb", "#e8e8e4", "#d8e2dc"],
  ["#edf6f9", "#83c5be", "#ffddd2", "#e29578", "#006d77"],
  ["#f6fff8", "#eaf4f4", "#cce3de", "#a4c3b2", "#6b9080"],
] as const;

function frame(bg1: string, bg2: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#g)"/>${body}</svg>`;
}

function bear(x: number, y: number, r: number, c: string): string {
  const e = r * 0.42;
  return `<g opacity=".9"><circle cx="${x - r * 0.75}" cy="${y - r * 0.75}" r="${e}" fill="${c}"/><circle cx="${x + r * 0.75}" cy="${y - r * 0.75}" r="${e}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><ellipse cx="${x}" cy="${y + r * 0.3}" rx="${r * 0.42}" ry="${r * 0.3}" fill="#fff8f0"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.15}" r="${r * 0.09}" fill="#3b2f2f"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.15}" r="${r * 0.09}" fill="#3b2f2f"/><circle cx="${x}" cy="${y + r * 0.2}" r="${r * 0.1}" fill="#3b2f2f"/></g>`;
}

function flower(
  x: number,
  y: number,
  r: number,
  c: string,
  center: string,
): string {
  const petals = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return `<circle cx="${x + Math.cos(a) * r}" cy="${y + Math.sin(a) * r}" r="${r * 0.75}" fill="${c}"/>`;
  }).join("");
  return `<g opacity=".88">${petals}<circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="${center}"/></g>`;
}

function art(theme: "bear" | "flower" | "office", i: number): string {
  const p = PALETTES[i % PALETTES.length] ?? PALETTES[0];
  const [a, b, c, d, e] = p;
  let body = "";
  if (theme === "bear") {
    for (let k = 0; k < 9; k++)
      body += bear(
        60 + rnd() * 480,
        60 + rnd() * 500,
        30 + rnd() * 40,
        pick(["#c8a27a", "#b08968", "#ddb892", "#e6ccb2"]),
      );
  } else if (theme === "flower") {
    for (let k = 0; k < 14; k++)
      body += flower(
        rnd() * W,
        rnd() * (H - 200),
        18 + rnd() * 30,
        pick([c, d, e, "#ffafcc", "#cdb4db"]),
        "#ffd166",
      );
  } else {
    const step = 40 + (i % 3) * 20;
    for (let x = 0; x <= W; x += step)
      body += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${d}" stroke-width="2" opacity=".5"/>`;
    for (let y = 0; y <= H; y += step)
      body += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${d}" stroke-width="2" opacity=".5"/>`;
    for (let k = 0; k < 6; k++)
      body += `<rect x="${rnd() * 480}" y="${rnd() * 520}" width="${60 + rnd() * 90}" height="${40 + rnd() * 60}" rx="10" fill="${pick([c, e, "#ffffff"])}" opacity=".85"/>`;
  }
  // faixa clara embaixo, onde ficam os textos do layout padrão
  body += `<rect x="40" y="560" width="520" height="150" rx="24" fill="#ffffff" opacity=".55"/>`;
  return frame(a, b, body);
}

// --- Loja da Capricha (SHOWCASE): capas, banner e foto com a marca (logo e ícone de public/brand) ---
const brandFile = (name: string) =>
  readFile(new URL(`../../../public/brand/${name}`, import.meta.url));
const pngHref = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;
const LOGO_RATIO = 151 / 442; // capricha-logo.png
const ICON_RATIO = 187 / 132; // capricha-icone.png
const BRAND = {
  raspberry: "#c04a62",
  cream: "#fbf3ec",
  blush: "#f6dfe4",
  sage: "#d7e3d3",
  butter: "#f6e7c1",
  lilac: "#e6dcf0",
} as const;
const BRAND_BGS = [
  BRAND.blush,
  BRAND.cream,
  BRAND.sage,
  BRAND.butter,
  BRAND.lilac,
] as const;

function sparkle(x: number, y: number, r: number, c: string): string {
  const k = r * 0.28;
  return `<path d="M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r}Z" fill="${c}"/>`;
}

function logoImage(logo: string, cx: number, cy: number, w: number): string {
  const h = w * LOGO_RATIO;
  return `<image xlink:href="${logo}" x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}"/>`;
}

/** Capa da Capricha: 0 = logo grande e brilhos, 1 = listras, 2 = bolinhas. Faixa clara embaixo para o nome. */
function brandArt(theme: number, i: number, logo: string): string {
  const bg = BRAND_BGS[i % BRAND_BGS.length] ?? BRAND.blush;
  let body = "";
  if (theme === 0) {
    for (let k = 0; k < 7; k++)
      body += sparkle(
        40 + rnd() * 520,
        // fora da faixa do logo (y 220–380) e da faixa do nome (560+)
        k % 2 ? 40 + rnd() * 140 : 410 + rnd() * 120,
        10 + rnd() * 18,
        k % 2 ? BRAND.raspberry : "#ffffff",
      );
    body += logoImage(logo, W / 2, 300, 420);
  } else if (theme === 1) {
    const step = 36 + (i % 3) * 14;
    const tone = i % 2 ? BRAND.raspberry : "#ffffff";
    for (let x = -H; x < W + H; x += step * 2)
      body += `<rect x="${x}" y="-200" width="${step}" height="${H + 400}" fill="${tone}" opacity="${i % 2 ? 0.16 : 0.7}" transform="rotate(${i % 2 ? 0 : 20} ${W / 2} ${H / 2})"/>`;
    body += `<rect x="120" y="190" width="360" height="150" rx="75" fill="${BRAND.cream}"/>`;
    body += logoImage(logo, W / 2, 265, 280);
  } else {
    const gap = 60 + (i % 3) * 16;
    for (let y = gap / 2; y < H; y += gap)
      for (let x = (y / gap) % 2 ? gap / 2 : gap; x < W; x += gap)
        body += `<circle cx="${x}" cy="${y}" r="${8 + (i % 3) * 4}" fill="${i % 2 ? "#ffffff" : BRAND.raspberry}" opacity="${i % 2 ? 0.9 : 0.22}"/>`;
    body += `<circle cx="${W / 2}" cy="290" r="150" fill="${BRAND.cream}"/>`;
    body += logoImage(logo, W / 2, 290, 250);
  }
  body += `<rect x="40" y="560" width="520" height="150" rx="24" fill="#ffffff" opacity=".7"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${body}</svg>`;
}

const db = getSystemDb();
await ensureBucket();
const logoHref = SHOWCASE ? pngHref(await brandFile("capricha-logo.png")) : "";
const [store] = await db
  .select()
  .from(schema.stores)
  .where(eq(schema.stores.slug, SLUG));
if (!store) throw new Error(`loja ${SLUG} não existe: rode pnpm db:seed antes`);
const storeId = store.id;
if (process.env.SEED_ONLY_INTERIORS) {
  await seedInteriors();
  console.log(`miolos com imagem em /${SLUG}`);
  process.exit(0);
}

await db.delete(schema.coverArts).where(eq(schema.coverArts.storeId, storeId));
const themes = await db
  .select()
  .from(schema.themes)
  .where(eq(schema.themes.storeId, storeId))
  .orderBy(schema.themes.position);
const prods = await db
  .select()
  .from(schema.products)
  .where(eq(schema.products.storeId, storeId))
  .orderBy(schema.products.position);
const kinds = ["bear", "flower", "office"] as const;
const names = SHOWCASE
  ? (["capricha", "listras", "bolinhas"] as const)
  : (["ursinhos", "flores", "escritorio"] as const);

let created = 0;
for (const [ti, theme] of themes.entries()) {
  const kind = kinds[ti % kinds.length] ?? "flower";
  for (let i = 0; i < PER_THEME; i++) {
    const artId = crypto.randomUUID();
    const svg = SHOWCASE ? brandArt(ti % 3, i, logoHref) : art(kind, i + ti);
    const originalKey = keys.artOriginal(storeId, artId, "png");
    const webKey = keys.artWeb(storeId, artId);
    const thumbKey = keys.artThumb(storeId, artId);
    await putObject(originalKey, await raster(svg, 2400, "png"), "image/png");
    await putObject(webKey, await raster(svg, 1200, "webp"), "image/webp");
    await putObject(thumbKey, await raster(svg, 400, "webp"), "image/webp");
    await db.insert(schema.coverArts).values({
      id: artId,
      storeId,
      fileName: `${names[ti % names.length]}-${String(i + 1).padStart(2, "0")}.png`,
      status: "ready",
      pixelWidth: 2400,
      pixelHeight: 3200,
      webKey,
      thumbKey,
      originalKey,
    });
    await db
      .insert(schema.coverArtThemes)
      .values({ storeId, coverArtId: artId, themeId: theme.id });
    for (const [pi, product] of prods.entries()) {
      const featured = i < (pi === 0 ? 2 : 1) ? ti * 2 + i : null;
      await db.insert(schema.designs).values({
        storeId,
        productId: product.id,
        coverArtId: artId,
        featuredPosition: featured,
      });
    }
    created++;
  }
}

const avatarKey = keys.avatar(storeId, "webp");
const bannerKey = keys.banner(storeId, "webp");
await putObject(
  avatarKey,
  await raster(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><rect width="200" height="200" fill="#f4c7c3"/>${flower(100, 100, 38, "#fff", "#e07a8a")}</svg>`,
    400,
    "webp",
  ),
  "image/webp",
);
let bannerBody = "";
for (let k = 0; k < 26; k++)
  bannerBody += flower(
    rnd() * 1500,
    rnd() * 500,
    20 + rnd() * 34,
    pick(["#ffd6e0", "#fff", "#ffc8dd", "#cdb4db"]),
    "#ffd166",
  );
await putObject(
  bannerKey,
  await raster(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 500" width="1500" height="500"><defs><linearGradient id="b" x1="0" x2="1"><stop offset="0" stop-color="#f7a8b8"/><stop offset="1" stop-color="#f6d6ad"/></linearGradient></defs><rect width="1500" height="500" fill="url(#b)"/>${bannerBody}</svg>`,
    1500,
    "webp",
  ),
  "image/webp",
);
if (SHOWCASE) {
  // Foto: o ícone (caderno, retrato) centralizado num quadrado creme, para caber no círculo.
  const icon = pngHref(await brandFile("capricha-icone.png"));
  const ih = 290;
  const iw = ih / ICON_RATIO;
  await putObject(
    avatarKey,
    await raster(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 400 400" width="400" height="400"><rect width="400" height="400" fill="${BRAND.cream}"/><image xlink:href="${icon}" x="${200 - iw / 2}" y="${200 - ih / 2}" width="${iw}" height="${ih}"/></svg>`,
      400,
      "webp",
    ),
    "image/webp",
  );
  // Banner: só o nome, centralizado (a loja corta em cima e embaixo).
  await putObject(
    bannerKey,
    await raster(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1500 500" width="1500" height="500"><defs><linearGradient id="b" x1="0" x2="1"><stop offset="0" stop-color="${BRAND.cream}"/><stop offset="1" stop-color="${BRAND.blush}"/></linearGradient></defs><rect width="1500" height="500" fill="url(#b)"/>${logoImage(logoHref, 750, 250, 560)}</svg>`,
      1500,
      "webp",
    ),
    "image/webp",
  );
}
await db
  .update(schema.stores)
  .set({ avatarKey, bannerKey })
  .where(eq(schema.stores.id, storeId));

// Miolos: uma página dupla por miolo (material e opções dos produtos com o mesmo nome), desenhada pela
// categoria — é a miniatura que a cliente vê ao escolher o miolo e a página aberta do 3D.
function interiorStyle(name: string) {
  const styles: Record<
    string,
    { accent: string; line: string; flowers?: boolean }
  > = {
    Floral: { accent: "#c96b80", line: "#ecc9d2", flowers: true },
    Minimalista: { accent: "#3b3530", line: "#ddd8d2" },
    "Pautado simples": { accent: "#5b7fa6", line: "#c9d8e8" },
  };
  return styles[name] ?? { accent: "#b5546a", line: "#ddd2c8" };
}
function interiorSvg(name: string, layout: string | null): string {
  const st = interiorStyle(name);
  const PW = 800;
  const PH = 1100;
  const parts: string[] = [];
  const lines = (x: number, y0: number, y1: number) => {
    for (let y = y0 + 48; y < y1; y += 48)
      parts.push(
        `<line x1="${x}" x2="${x + PW - 160}" y1="${y}" y2="${y}" stroke="${st.line}" stroke-width="3"/>`,
      );
  };
  const day = (x: number, y0: number, y1: number) => {
    parts.push(
      `<rect x="${x}" y="${y0}" width="220" height="40" rx="12" fill="${st.accent}"/>`,
    );
    parts.push(
      `<rect x="${x + 240}" y="${y0 + 14}" width="120" height="12" rx="6" fill="${st.line}"/>`,
    );
    lines(x, y0 + 30, y1);
  };
  for (const x0 of [0, PW]) {
    const x = x0 + 90;
    if (layout === "one_day") day(x, 90, PH - 70);
    else if (layout === "two_days") {
      day(x, 90, 540);
      day(x, 590, PH - 70);
    } else if (layout === "weekly")
      for (let i = 0; i < 4; i++) day(x, 90 + i * 240, 300 + i * 240);
    else if (layout === "monthly")
      for (let i = 0; i < 20; i++)
        parts.push(
          `<rect x="${x + (i % 4) * 160}" y="${110 + Math.floor(i / 4) * 185}" width="150" height="175" fill="none" stroke="${st.line}" stroke-width="3"/>`,
        );
    else lines(x, 60, PH - 60);
    if (st.flowers)
      for (const [cx, cy] of [
        [x0 + PW - 90, 60],
        [x0 + 70, PH - 60],
      ])
        parts.push(
          `<g fill="${st.accent}" opacity=".55">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${cx}" cy="${cy - 22}" rx="12" ry="22" transform="rotate(${a} ${cx} ${cy})"/>`).join("")}</g><circle cx="${cx}" cy="${cy}" r="10" fill="#f6d6ad"/>`,
        );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW * 2} ${PH}" width="${PW * 2}" height="${PH}"><rect width="${PW * 2}" height="${PH}" fill="#fffdf8"/>${parts.join("")}<rect x="${PW - 6}" width="12" height="${PH}" fill="#000" opacity=".06"/></svg>`;
}
/** Com SEED_ONLY_INTERIORS=1 roda só isto (sem apagar capas): dá imagem aos miolos de uma loja existente. */
async function seedInteriors() {
  const interiorMaterials = await db
    .select()
    .from(schema.materials)
    .where(
      and(
        eq(schema.materials.storeId, storeId),
        eq(schema.materials.kind, "interior"),
      ),
    );
  for (const m of interiorMaterials) {
    const imageKey = keys.materialImage(storeId, crypto.randomUUID(), "webp");
    await putObject(
      imageKey,
      await raster(interiorSvg(m.name, m.interiorLayout), 1600, "webp"),
      "image/webp",
    );
    await db
      .update(schema.materials)
      .set({ imageKey })
      .where(eq(schema.materials.id, m.id));
    const groups = await db
      .select({ id: schema.optionGroups.id })
      .from(schema.optionGroups)
      .where(
        and(
          eq(schema.optionGroups.storeId, storeId),
          eq(schema.optionGroups.kind, "interior"),
        ),
      );
    if (groups.length)
      await db
        .update(schema.options)
        .set({ spreadImageKey: imageKey, interiorLayout: m.interiorLayout })
        .where(
          and(
            inArray(
              schema.options.groupId,
              groups.map((g) => g.id),
            ),
            eq(schema.options.name, m.name),
          ),
        );
  }
}
await seedInteriors();

if (SHOWCASE) {
  console.log(`${created} capas criadas na loja de demonstração /${SLUG}`);
  process.exit(0);
}

// slug antigo → redireciona (90 dias)
await db
  .delete(schema.storeSlugRedirects)
  .where(eq(schema.storeSlugRedirects.oldSlug, "ana-papel"));
await db.insert(schema.storeSlugRedirects).values({
  oldSlug: "ana-papel",
  storeId,
  expiresAt: new Date(Date.now() + 90 * 864e5),
});

// loja suspensa
await db
  .delete(schema.stores)
  .where(and(inArray(schema.stores.slug, ["loja-suspensa"])));
await db.insert(schema.stores).values({
  ownerUserId: "demo-suspended",
  slug: "loja-suspensa",
  name: "Loja Suspensa",
  whatsapp: "5511988887777",
  status: "suspended",
  suspendedReason: "teste",
});

console.log(
  `${created} capas criadas em /${SLUG}; /ana-papel redireciona; /loja-suspensa suspensa`,
);
process.exit(0);
