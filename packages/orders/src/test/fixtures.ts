// Loja de teste completa (produto, tamanho, opções, fonte, capas) direto no banco do worktree.

import { randomUUID } from "node:crypto";
import { getSystemDb, schema } from "@capaki/db";
import { findCreditPack } from "@capaki/domain";
import { type CoverDesign, DEFAULT_SPEC } from "@capaki/print-engine";
import { eq, inArray } from "drizzle-orm";
import type { CartItemInput } from "../catalog";

const db = getSystemDb();
const created: string[] = [];
let platformFontId: string | undefined;

export const TEST_FONT_ID = "platform:fonte-de-teste";

export async function ensurePlatformFont(): Promise<void> {
  if (platformFontId) return;
  const [existing] = await db
    .select()
    .from(schema.fonts)
    .where(eq(schema.fonts.family, "Fonte de Teste"));
  if (existing) {
    platformFontId = existing.id;
    return;
  }
  const [row] = await db
    .insert(schema.fonts)
    .values({
      family: "Fonte de Teste",
      source: "platform",
      fileKey: "platform/fonts/teste.ttf",
    })
    .returning();
  platformFontId = row?.id;
}

export interface TestStore {
  storeId: string;
  slug: string;
  productId: string;
  sizeId: string;
  inactiveSizeId: string;
  wireGroupId: string;
  wireOptionIds: [string, string];
  backGroupId: string;
  backSolidOptionId: string;
  artId: string;
  lowResArtId: string;
  designId: string;
  uploadId: string;
}

export async function createTestStore(
  opts: { credits?: number; status?: "active" | "suspended" } = {},
): Promise<TestStore> {
  await ensurePlatformFont();
  const tag = randomUUID().slice(0, 8);
  const [store] = await db
    .insert(schema.stores)
    .values({
      ownerUserId: `test-${tag}`,
      slug: `teste-${tag}`,
      name: `Loja ${tag}`,
      whatsapp: "5511988887777",
      creditBalance: opts.credits ?? 0,
      status: opts.status ?? "active",
    })
    .returning();
  if (!store) throw new Error("loja");
  created.push(store.id);
  const storeId = store.id;
  const [product] = await db
    .insert(schema.products)
    .values({
      storeId,
      name: "Agenda 2027",
      kind: "agenda",
      // Layout padrão = as caixas de artDesign (a cliente só troca o texto).
      defaultTextLayout: artDesign("layout").textBoxes,
    })
    .returning();
  if (!product) throw new Error("produto");
  const spec = {
    ...DEFAULT_SPEC,
    trimWidth: 155,
    trimHeight: 215,
    coverType: "hard_wrap" as const,
  };
  const [size, inactive] = await db
    .insert(schema.productSizes)
    .values([
      {
        storeId,
        productId: product.id,
        label: "A5",
        printSpec: spec,
        priceCents: 6000,
        isDefault: true,
      },
      {
        storeId,
        productId: product.id,
        label: "A4",
        printSpec: spec,
        priceCents: 9000,
        active: false,
      },
    ])
    .returning();
  if (!size || !inactive) throw new Error("tamanho");
  const [wire, back] = await db
    .insert(schema.optionGroups)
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
    ])
    .returning();
  if (!wire || !back) throw new Error("grupos");
  const [gold, silver, sameBack, solidBack] = await db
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
        name: "Prata",
        colorHex: "#c0c0c0",
        position: 1,
      },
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
        name: "Rosa",
        backCover: { kind: "solid", colorHex: "#f6dfe4" },
        position: 1,
      },
    ])
    .returning();
  if (!gold || !silver || !sameBack || !solidBack) throw new Error("opções");
  await db
    .update(schema.optionGroups)
    .set({ defaultOptionId: gold.id })
    .where(eq(schema.optionGroups.id, wire.id));
  await db
    .update(schema.optionGroups)
    .set({ defaultOptionId: sameBack.id })
    .where(eq(schema.optionGroups.id, back.id));
  const [art, lowRes] = await db
    .insert(schema.coverArts)
    .values([
      {
        storeId,
        fileName: "ursinho.png",
        status: "ready",
        pixelWidth: 2400,
        pixelHeight: 3200,
        originalKey: `stores/${storeId}/arts/a/original.png`,
      },
      {
        storeId,
        fileName: "pequena.png",
        status: "ready",
        pixelWidth: 800,
        pixelHeight: 1000,
        originalKey: `stores/${storeId}/arts/b/original.png`,
      },
    ])
    .returning();
  if (!art || !lowRes) throw new Error("capas");
  const [design] = await db
    .insert(schema.designs)
    .values({ storeId, productId: product.id, coverArtId: art.id })
    .returning();
  if (!design) throw new Error("modelo");
  const [upload] = await db
    .insert(schema.customerUploads)
    .values({
      storeId,
      originalKey: `stores/${storeId}/customer-uploads/x/original.jpg`,
      status: "ready",
      pixelWidth: 3000,
      pixelHeight: 4000,
      rightsConfirmed: true,
      expiresAt: new Date(Date.now() + 7 * 86400000),
    })
    .returning();
  if (!upload) throw new Error("upload");
  return {
    storeId,
    slug: store.slug,
    productId: product.id,
    sizeId: size.id,
    inactiveSizeId: inactive.id,
    wireGroupId: wire.id,
    wireOptionIds: [gold.id, silver.id],
    backGroupId: back.id,
    backSolidOptionId: solidBack.id,
    artId: art.id,
    lowResArtId: lowRes.id,
    designId: design.id,
    uploadId: upload.id,
  };
}

export function artDesign(artId: string, text = "Ana Clara"): CoverDesign {
  return {
    background: {
      kind: "art",
      artId,
      pixelSize: { width: 99999, height: 99999 },
    },
    textBoxes: [
      {
        id: "nome",
        text,
        fontId: TEST_FONT_ID,
        colorHex: "#3b2f2f",
        fontSize: 14,
        x: 30,
        y: 150,
        width: 110,
        align: "center",
      },
    ],
    backCover: { kind: "same_as_front" },
  };
}

export function cartItem(
  s: TestStore,
  overrides: Partial<CartItemInput> = {},
): CartItemInput {
  return {
    localId: randomUUID(),
    productId: s.productId,
    productSizeId: s.sizeId,
    mode: "ready_design",
    designId: s.designId,
    design: artDesign(s.artId),
    optionIds: { [s.wireGroupId]: s.wireOptionIds[1] },
    quantity: 1,
    ...overrides,
  };
}

let phoneSeq = 0;
/** WhatsApp diferente a cada chamada (para não bater no limite por cliente). */
export function nextPhone(): string {
  phoneSeq++;
  return `11 9${String(10000000 + ((Date.now() + phoneSeq * 7919) % 89999999)).slice(0, 8)}`;
}

export async function storeCredits(storeId: string) {
  const [s] = await db
    .select({
      balance: schema.stores.creditBalance,
      reserved: schema.stores.creditReserved,
    })
    .from(schema.stores)
    .where(eq(schema.stores.id, storeId));
  if (!s) throw new Error("loja sumiu");
  return s;
}

export async function ledgerOf(storeId: string) {
  return db
    .select()
    .from(schema.creditLedger)
    .where(eq(schema.creditLedger.storeId, storeId))
    .orderBy(schema.creditLedger.createdAt);
}

export async function orderStatus(orderId: string) {
  const [o] = await db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.id, orderId));
  if (!o) throw new Error("pedido sumiu");
  return o;
}

/**
 * Pagamento pendente direto no banco (cobrança da assinatura sem fatura do Mercado Pago), para testar
 * crédito e criação da loja. Com `userId` e sem `storeId` = primeira assinatura, antes da loja.
 */
export async function insertPayment(input: {
  storeId?: string | null;
  userId?: string | null;
  packKey: string;
  coupon?: { code: string; bonusCredits: number } | null;
}): Promise<typeof schema.payments.$inferSelect> {
  const pack = findCreditPack(input.packKey);
  if (!pack) throw new Error(`plano ${input.packKey}`);
  const [row] = await db
    .insert(schema.payments)
    .values({
      storeId: input.storeId ?? null,
      userId: input.userId ?? null,
      packKey: pack.key,
      credits: pack.credits,
      amountCents: pack.priceCents,
      source: "subscription",
      couponCode: input.coupon?.code ?? null,
      couponBonusCredits: input.coupon?.bonusCredits ?? 0,
    })
    .returning();
  if (!row) throw new Error("falha ao criar pagamento");
  return row;
}

export async function dropTestStores(): Promise<void> {
  if (created.length === 0) return;
  const ids = created.splice(0);
  for (const t of [
    schema.creditLedger,
    schema.payments,
    schema.subscriptions,
    schema.orderEvents,
    schema.orderItemVersions,
    schema.orderItems,
    schema.orders,
    schema.customerUploads,
    schema.designs,
    schema.coverArts,
    schema.options,
    schema.optionGroups,
    schema.productSizes,
    schema.products,
  ])
    await db.delete(t).where(inArray(t.storeId, ids));
  await db.delete(schema.stores).where(inArray(schema.stores.id, ids));
}
