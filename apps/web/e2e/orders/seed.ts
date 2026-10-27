// Semente idempotente dos testes de pedidos e créditos. Só mexe em lojas com prefixo "e2e-orders-":
// apaga (cascata no banco + arquivos no S3) e recria a cada execução.
//
// Cada projeto (mobile, desktop) ganha as próprias lojas, porque os testes mudam o estado
// (aprovar, recusar, comprar créditos) e o globalSetup roda uma vez só para os dois projetos:
//   lista   pedidos em todos os estados (abas e contadores; só leitura)
//   acoes   aprovar/PDF/produção/entrega, recusar, editar item
//   espera  pedido em espera por falta de crédito + tela de créditos e extrato
//   loja    loja pública para a cliente (pedido pelo /{slug} e acompanhamento)
// As vendedoras entram de verdade pelo Better Auth (cadastro ou login via API); os cookies vão
// para o manifesto que os testes leem (`fixtures.ts`).
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { getSystemDb, schema } from "@capaki/db";
import { normalizeWhatsapp } from "@capaki/domain";
import {
  adjustCredits,
  cancelOrderByToken,
  changeOrderStatus,
  dispatchJobs,
  expireDueOrders,
  type PlaceOrderResult,
  placeOrder,
} from "@capaki/orders";
import { DEFAULT_SPEC } from "@capaki/print-engine";
import { deletePrefix, ensureBucket, keys, putObject } from "@capaki/storage";
import { type FullConfig, request } from "@playwright/test";
import { asc, eq, like } from "drizzle-orm";
import { loadEnv } from "./env";
import {
  type Cookie,
  MANIFEST,
  MANIFEST_DIR,
  type Manifest,
  PREFIX,
  PROJECTS,
  ROLES,
  type Role,
  type SeedOrder,
  type SeedStore,
} from "./manifest";

export const PASSWORD = "senha-e2e-pedidos";

// ---------------------------------------------------------------------------------------------
// PNG mínimo (sem sharp): degradê vertical RGB, filtro "none" por linha.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function gradientPng(
  width: number,
  height: number,
  from: [number, number, number],
  to: [number, number, number],
): Buffer {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const t = y / Math.max(1, height - 1);
    const px = from.map((f, i) => Math.round(f + ((to[i] ?? f) - f) * t));
    const off = y * row;
    raw[off] = 0;
    for (let x = 0; x < width; x++) {
      raw[off + 1 + x * 3] = px[0] ?? 0;
      raw[off + 2 + x * 3] = px[1] ?? 0;
      raw[off + 3 + x * 3] = px[2] ?? 0;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const ARTS: {
  name: string;
  from: [number, number, number];
  to: [number, number, number];
}[] = [
  { name: "rosa.png", from: [249, 197, 209], to: [195, 166, 240] },
  { name: "mar.png", from: [165, 243, 252], to: [37, 99, 235] },
  { name: "sol.png", from: [253, 230, 138], to: [249, 115, 22] },
];
// 1800×2400 px cobre A5 com sangria acima de 200 DPI (sem aviso de baixa resolução).
const ART_FILES = ARTS.map((a) => ({
  ...a,
  original: gradientPng(1800, 2400, a.from, a.to),
  thumb: gradientPng(300, 400, a.from, a.to),
}));

// ---------------------------------------------------------------------------------------------

const DEFAULT_LAYOUT = [
  {
    id: "nome",
    text: "Seu nome",
    fontId: "platform:great-vibes",
    colorHex: "#3b2f2f",
    fontSize: 14,
    x: 30,
    y: 150,
    width: 110,
    align: "center" as const,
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
    align: "center" as const,
  },
];

interface Catalog {
  productId: string;
  sizeId: string;
  artIds: string[];
  designIds: string[];
}

async function createCatalog(storeId: string): Promise<Catalog> {
  const db = getSystemDb();
  const [product] = await db
    .insert(schema.products)
    .values({
      storeId,
      name: "Agenda 2027",
      kind: "agenda",
      position: 0,
      defaultTextLayout: DEFAULT_LAYOUT,
    })
    .returning();
  if (!product) throw new Error("seed: produto não criado");
  const [a5] = await db
    .insert(schema.productSizes)
    .values([
      {
        storeId,
        productId: product.id,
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
        productId: product.id,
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
    ])
    .returning();
  if (!a5) throw new Error("seed: tamanho não criado");

  const [wire] = await db
    .insert(schema.optionGroups)
    .values({
      storeId,
      productId: product.id,
      name: "Cor do arame",
      kind: "wire",
      position: 0,
    })
    .returning();
  if (!wire) throw new Error("seed: grupo não criado");
  const [gold] = await db
    .insert(schema.options)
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
        name: "Rosa",
        colorHex: "#e8a0b4",
        position: 1,
      },
    ])
    .returning();
  if (gold)
    await db
      .update(schema.optionGroups)
      .set({ defaultOptionId: gold.id })
      .where(eq(schema.optionGroups.id, wire.id));

  const artIds: string[] = [];
  const designIds: string[] = [];
  for (const [i, art] of ART_FILES.entries()) {
    const id = crypto.randomUUID();
    const originalKey = keys.artOriginal(storeId, id, "png");
    // Chaves canônicas (a rota /m/ só serve web.webp/thumb.webp). O conteúdo é PNG: o navegador
    // reconhece a imagem pelo conteúdo e o worker lê com sharp, que também detecta o formato.
    const webKey = keys.artWeb(storeId, id);
    const thumbKey = keys.artThumb(storeId, id);
    await putObject(originalKey, art.original, "image/png");
    await putObject(webKey, art.original, "image/webp");
    await putObject(thumbKey, art.thumb, "image/webp");
    await db.insert(schema.coverArts).values({
      id,
      storeId,
      fileName: art.name,
      status: "ready",
      pixelWidth: 1800,
      pixelHeight: 2400,
      originalKey,
      webKey,
      thumbKey,
    });
    const [design] = await db
      .insert(schema.designs)
      .values({
        storeId,
        productId: product.id,
        coverArtId: id,
        featuredPosition: i === 0 ? 0 : null,
      })
      .returning();
    if (!design) throw new Error("seed: modelo não criado");
    artIds.push(id);
    designIds.push(design.id);
  }
  return { productId: product.id, sizeId: a5.id, artIds, designIds };
}

/** Item de carrinho com o modelo `n` do catálogo e o nome no primeiro texto. */
function cartItem(cat: Catalog, n: number, name: string, quantity = 1) {
  const artId = cat.artIds[n % cat.artIds.length] ?? "";
  return {
    productId: cat.productId,
    productSizeId: cat.sizeId,
    mode: "ready_design" as const,
    designId: cat.designIds[n % cat.designIds.length],
    design: {
      background: {
        kind: "art" as const,
        artId,
        pixelSize: { width: 1800, height: 2400 },
      },
      textBoxes: DEFAULT_LAYOUT.map((t) =>
        t.id === "nome" ? { ...t, text: name } : t,
      ),
      backCover: { kind: "same_as_front" as const },
    },
    optionIds: {},
    quantity,
  };
}

let ipCounter = 0;

async function order(
  store: { slug: string },
  customerName: string,
  customerWhatsapp: string,
  items: ReturnType<typeof cartItem>[],
  appUrl: string,
): Promise<SeedOrder & { status: string }> {
  ipCounter++;
  const { result, jobs } = await placeOrder(
    { storeSlug: store.slug, customerName, customerWhatsapp, items },
    // IP diferente por pedido: o antispam limita 3 pendentes por IP.
    { ip: `10.77.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`, appUrl },
  );
  await dispatchJobs(jobs);
  if (!result.ok)
    throw new Error(`seed: pedido de ${customerName}: ${result.message}`);
  const ok = result as Extract<PlaceOrderResult, { ok: true }>;
  const rows = await getSystemDb()
    .select({ id: schema.orderItems.id })
    .from(schema.orderItems)
    .where(eq(schema.orderItems.orderId, ok.orderId))
    .orderBy(asc(schema.orderItems.position));
  return {
    id: ok.orderId,
    itemIds: rows.map((i) => i.id),
    number: ok.orderNumber,
    token: ok.trackingToken,
    customerName,
    customerWhatsapp: normalizeWhatsapp(customerWhatsapp) ?? customerWhatsapp,
    status: ok.status,
  };
}

/** Cadastra (ou entra, se já existe) a vendedora pela API do Better Auth. */
async function sellerSession(
  baseURL: string,
  email: string,
  name: string,
): Promise<{ userId: string; cookies: Cookie[] }> {
  const ctx = await request.newContext({
    baseURL,
    extraHTTPHeaders: { origin: baseURL },
  });
  try {
    let res = await ctx.post("/api/auth/sign-in/email", {
      data: { email, password: PASSWORD },
    });
    if (!res.ok())
      res = await ctx.post("/api/auth/sign-up/email", {
        data: { email, password: PASSWORD, name },
      });
    if (!res.ok())
      throw new Error(
        `seed: login de ${email} falhou (${res.status()}): ${await res.text()}`,
      );
    const body = (await res.json()) as { user?: { id?: string } };
    const userId = body.user?.id;
    if (!userId) throw new Error(`seed: login de ${email} sem usuário`);
    return {
      userId,
      cookies: (await ctx.storageState()).cookies as Cookie[],
    };
  } finally {
    await ctx.dispose();
  }
}

const NAMES: Record<Role, string> = {
  lista: "Ateliê Lista E2E",
  acoes: "Ateliê Ações E2E",
  espera: "Ateliê Espera E2E",
  loja: "Papelaria Loja E2E",
};

/** WhatsApp de cliente único por loja/pedido: (11) 9PPRR-00NN. */
const phone = (p: number, r: number, n: number) =>
  `(11) 9${p}${r}${String(n).padStart(2, "0")}-${String(1000 + n).slice(-4)}`;

export default async function seed(config: FullConfig) {
  loadEnv();
  const baseURL =
    (config.projects[0]?.use.baseURL as string | undefined) ??
    "http://localhost:3102";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? baseURL;
  const db = getSystemDb();
  await ensureBucket();

  // Limpeza: lojas antigas do prefixo (banco em cascata + arquivos).
  const old = await db
    .select({ id: schema.stores.id })
    .from(schema.stores)
    .where(like(schema.stores.slug, `${PREFIX}%`));
  for (const s of old) await deletePrefix(`${keys.storePrefix(s.id)}/`);
  await db.delete(schema.stores).where(like(schema.stores.slug, `${PREFIX}%`));

  const manifest = {} as Manifest;
  for (const [pi, project] of PROJECTS.entries()) {
    manifest[project] = {} as Record<Role, SeedStore>;
    for (const [ri, role] of ROLES.entries()) {
      const slug = `${PREFIX}${project}-${role}`;
      const name = NAMES[role];
      const whatsapp = `55219${pi}${ri}000000`.slice(0, 13);
      const session =
        role === "loja"
          ? { userId: `${slug}-owner`, cookies: [] }
          : await sellerSession(baseURL, `${slug}@example.com`, name);
      const [store] = await db
        .insert(schema.stores)
        .values({ ownerUserId: session.userId, slug, name, whatsapp })
        .returning();
      if (!store) throw new Error(`seed: loja ${slug} não criada`);
      const cat = await createCatalog(store.id);
      const entry: SeedStore = {
        slug,
        name,
        storeId: store.id,
        productId: cat.productId,
        whatsapp,
        cookies: session.cookies,
        orders: {},
      };
      manifest[project][role] = entry;
      const owner = session.userId;
      const ph = (n: number) => phone(pi, ri, n);
      const place = async (
        key: string,
        customer: string,
        n: number,
        items = [cartItem(cat, n, customer)],
      ) => {
        const o = await order(entry, customer, ph(n), items, appUrl);
        entry.orders[key] = o;
        return o;
      };
      const to = (
        o: SeedOrder,
        status: "approved" | "rejected" | "in_production" | "delivered",
      ) =>
        changeOrderStatus({
          storeId: store.id,
          orderId: o.id,
          to: status,
          actorUserId: owner,
        });

      if (role === "lista") {
        // Contadores esperados: novos 2, em espera 1, aprovados 1, em produção 1, entregues 2,
        // encerrados 3 (recusado, cancelado, expirado).
        // 7 créditos: os 7 primeiros pedidos reservam 1 cada.
        await adjustCredits(store.id, 7, "Créditos do teste e2e", "admin");
        await place("novo1", "Alice Novo", 1);
        await place("novo2", "Bruna Novo", 2);
        const aprovado = await place("aprovado", "Carla Aprovado", 3);
        const producao = await place("producao", "Diana Producao", 4);
        const entregue1 = await place("entregue1", "Elisa Entregue", 5);
        const entregue2 = await place("entregue2", "Fabi Entregue", 6);
        const recusado = await place("recusado", "Gabi Recusado", 7);
        await to(aprovado, "approved");
        for (const o of [producao, entregue1, entregue2]) {
          await to(o, "approved");
          await to(o, "in_production");
        }
        await to(entregue1, "delivered");
        await to(entregue2, "delivered");
        // Recusa devolve 1 crédito: o cancelado o reserva e devolve de novo.
        await to(recusado, "rejected");
        const cancelado = await place("cancelado", "Hana Cancelado", 8);
        await cancelOrderByToken(cancelado.token);
        // 1 disponível: um pedido de 2 itens fica em espera.
        const espera = await place("espera", "Iris Espera", 9, [
          cartItem(cat, 0, "Iris"),
          cartItem(cat, 1, "Iris"),
        ]);
        if (espera.status !== "awaiting_credits")
          throw new Error(`seed: esperado em espera, veio ${espera.status}`);
        // Expirado: reserva o último crédito, o prazo vence e a rotina real expira (e devolve).
        const expirado = await place("expirado", "Julia Expirado", 10);
        await db
          .update(schema.orders)
          .set({ expiresAt: new Date(Date.now() - 60_000) })
          .where(eq(schema.orders.id, expirado.id));
        await expireDueOrders();
      } else if (role === "acoes") {
        await adjustCredits(store.id, 5, "Créditos do teste e2e", "admin");
        await place("aprovar", "Mariana Aprovar", 1);
        await place("recusar", "Natália Recusar", 2);
        await place("editar", "Olívia Editar", 3);
      } else if (role === "espera") {
        // 1 crédito: o primeiro pedido reserva e é aprovado (consumo); o segundo (2 itens) espera.
        await adjustCredits(store.id, 1, "Créditos do teste e2e", "admin");
        const primeiro = await place("consumido", "Paula Consumido", 1);
        await to(primeiro, "approved");
        const espera = await place("espera", "Quésia Espera", 2, [
          cartItem(cat, 0, "Quésia"),
          cartItem(cat, 1, "Quésia"),
        ]);
        if (espera.status !== "awaiting_credits")
          throw new Error(`seed: esperado em espera, veio ${espera.status}`);
      } else {
        // Loja pública: um pedido já em produção para conferir a linha do tempo.
        await adjustCredits(store.id, 10, "Créditos do teste e2e", "admin");
        const producao = await place("producao", "Rita Producao", 1);
        await to(producao, "approved");
        await to(producao, "in_production");
      }
    }
  }

  mkdirSync(MANIFEST_DIR, { recursive: true });
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  await warmUp(baseURL, manifest);
}

/**
 * `next dev` compila cada rota na primeira visita e o HMR recarrega as páginas abertas enquanto
 * isso acontece: visitar as rotas antes evita recargas no meio dos testes.
 */
async function warmUp(baseURL: string, manifest: Manifest) {
  const seller = manifest.mobile.acoes;
  const shop = manifest.mobile.loja;
  const order = Object.values(seller.orders)[0];
  const tracked = Object.values(shop.orders)[0];
  const paths = [
    "/painel/pedidos",
    "/painel/pedidos?aba=em-espera",
    "/painel/creditos",
    order && `/painel/pedidos/${order.id}`,
    order?.itemIds[0] &&
      `/painel/pedidos/${order.id}/itens/${order.itemIds[0]}`,
    `/${shop.slug}`,
    `/${shop.slug}/${shop.productId}`,
    `/${shop.slug}/${shop.productId}/personalizar`,
    `/${shop.slug}/carrinho`,
    tracked && `/pedido/${tracked.token}`,
  ].filter((p): p is string => Boolean(p));
  const ctx = await request.newContext({
    baseURL,
    storageState: { cookies: seller.cookies, origins: [] },
  });
  try {
    for (const path of paths) await ctx.get(path, { timeout: 120_000 });
  } finally {
    await ctx.dispose();
  }
}
