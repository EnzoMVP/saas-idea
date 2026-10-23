// STUB — substituído pelo módulo de pedidos e créditos (submit.ts / tracking.ts).
// Guarda pedidos EM MEMÓRIA (somem ao reiniciar o servidor) só para a loja funcionar de ponta a ponta em dev.
// Não reserva créditos, não grava no banco, não verifica o Turnstile de verdade.
// Gatilhos de teste no nome da cliente: "#nao-aceita" → store_not_accepting; "#limite" → too_many_pending;
// "#captcha" → captcha_failed.
import "server-only";
import { getSystemDb, schema, withStore } from "@capaki/db";
import type { ChosenOption } from "@capaki/db/schema";
import type { OrderStatus } from "@capaki/domain";
import { and, eq, inArray } from "drizzle-orm";
import { APP_URL } from "@/lib/brand";
import {
  buildOrderSubmittedMessage,
  normalizeBrazilWhatsapp,
  waMeLink,
} from "@/lib/whatsapp";
import type { CartItem, SubmitOrderInput, SubmitOrderResult } from "./contract";

type OrderRow = typeof schema.orders.$inferSelect;
type OrderItemRow = typeof schema.orderItems.$inferSelect;
type OrderEventRow = typeof schema.orderEvents.$inferSelect;

/** Formato assumido do retorno de `getOrderByTrackingToken` (linhas do banco). */
export interface TrackedOrder {
  order: OrderRow;
  items: OrderItemRow[];
  events: OrderEventRow[];
}

const g = globalThis as unknown as {
  __stubOrders?: Map<string, TrackedOrder>;
};
g.__stubOrders ??= new Map();
const memory: Map<string, TrackedOrder> = g.__stubOrders;

function fail(
  error: Extract<SubmitOrderResult, { ok: false }>["error"],
  message: string,
): SubmitOrderResult {
  return { ok: false, error, message };
}

export async function submitOrder(
  input: SubmitOrderInput,
  _ctx: { ip: string },
): Promise<SubmitOrderResult> {
  const [store] = await getSystemDb()
    .select()
    .from(schema.stores)
    .where(eq(schema.stores.slug, input.storeSlug));
  if (store?.status !== "active" || !store)
    return fail("store_unavailable", "Loja indisponível.");
  const whatsapp = normalizeBrazilWhatsapp(input.customerWhatsapp);
  const name = input.customerName.trim();
  if (!whatsapp || name.length < 2 || input.items.length === 0)
    return fail("invalid_input", "Dados inválidos.");
  if (!input.turnstileToken || name.includes("#captcha"))
    return fail("captcha_failed", "Captcha inválido.");
  if (name.includes("#nao-aceita"))
    return fail("store_not_accepting", "Loja não está aceitando pedidos.");
  if (name.includes("#limite"))
    return fail("too_many_pending", "Muitos pedidos pendentes.");

  const now = new Date();
  const orderId = crypto.randomUUID();
  const built = await withStore(store.id, async (tx) => {
    const rows: OrderItemRow[] = [];
    for (const [position, it] of input.items.entries()) {
      const [row] = await tx
        .select({ product: schema.products, size: schema.productSizes })
        .from(schema.productSizes)
        .innerJoin(
          schema.products,
          eq(schema.products.id, schema.productSizes.productId),
        )
        .where(
          and(
            eq(schema.productSizes.id, it.productSizeId),
            eq(schema.products.id, it.productId),
            eq(schema.products.active, true),
            eq(schema.productSizes.active, true),
          ),
        );
      if (!row) return null;
      const optIds = Object.values(it.optionIds);
      const opts = optIds.length
        ? await tx
            .select({ o: schema.options, g: schema.optionGroups })
            .from(schema.options)
            .innerJoin(
              schema.optionGroups,
              eq(schema.optionGroups.id, schema.options.groupId),
            )
            .where(inArray(schema.options.id, optIds))
        : [];
      if (opts.length !== optIds.length) return null;
      const chosen: ChosenOption[] = opts.map(({ o, g }) => ({
        groupId: g.id,
        groupName: g.name,
        groupKind: g.kind,
        optionId: o.id,
        optionName: o.name,
        colorHex: o.colorHex,
      }));
      rows.push({
        id: crypto.randomUUID(),
        storeId: store.id,
        orderId,
        position,
        productId: it.productId,
        productSizeId: it.productSizeId,
        designId: it.designId ?? null,
        mode: it.mode,
        productName: row.product.name,
        sizeLabel: row.size.label,
        printSpec: row.size.printSpec,
        unitPriceCents: row.size.priceCents,
        quantity: Math.max(1, Math.min(999, Math.round(it.quantity))),
        design: it.design,
        options: chosen,
        effectiveDpi: null,
        lowRes: false,
        thumbKey: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
    }
    return rows;
  });
  if (!built) return fail("item_unavailable", "Item indisponível.");

  const totalCents = built.reduce(
    (s, r) => s + r.unitPriceCents * r.quantity,
    0,
  );
  const number = 1000 + memory.size + 1;
  const trackingToken = crypto.randomUUID().replaceAll("-", "");
  const status: OrderStatus = "awaiting_approval";
  memory.set(trackingToken, {
    order: {
      id: orderId,
      storeId: store.id,
      number,
      status,
      customerName: name,
      customerWhatsapp: whatsapp,
      customerIpHash: null,
      trackingToken,
      totalCents,
      creditsRequired: built.length,
      hasLowResWarning: false,
      pdfKey: null,
      pdfGeneratedAt: null,
      submittedAt: now,
      statusChangedAt: now,
      expiresAt: new Date(now.getTime() + 7 * 864e5),
      approvedAt: null,
      deliveredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    items: built,
    events: [
      {
        id: crypto.randomUUID(),
        storeId: store.id,
        orderId,
        fromStatus: null,
        toStatus: status,
        actor: "customer",
        note: null,
        createdAt: now,
      },
    ],
  });

  const trackingUrl = `${APP_URL}/pedido/${trackingToken}`;
  return {
    ok: true,
    orderNumber: number,
    trackingToken,
    status,
    totalCents,
    sellerWhatsappLink: waMeLink(
      store.whatsapp,
      buildOrderSubmittedMessage({
        storeName: store.name,
        orderNumber: number,
        customerName: name,
        items: built.map((r) => ({
          productName: r.productName,
          sizeLabel: r.sizeLabel,
          quantity: r.quantity,
          unitPriceCents: r.unitPriceCents,
          options: r.options.map((o) => `${o.groupName}: ${o.optionName}`),
        })),
        totalCents,
        trackingUrl,
      }),
    ),
  };
}

export async function getOrderByTrackingToken(
  token: string,
): Promise<TrackedOrder | null> {
  return memory.get(token) ?? null;
}

export async function cancelOrderByCustomer(
  token: string,
): Promise<
  { ok: true } | { ok: false; error: "not_found" | "not_cancellable" }
> {
  const t = memory.get(token);
  if (!t) return { ok: false, error: "not_found" };
  const from = t.order.status;
  if (from !== "awaiting_approval" && from !== "awaiting_credits")
    return { ok: false, error: "not_cancellable" };
  const now = new Date();
  t.order = { ...t.order, status: "cancelled", statusChangedAt: now };
  t.events = [
    ...t.events,
    {
      id: crypto.randomUUID(),
      storeId: t.order.storeId,
      orderId: t.order.id,
      fromStatus: from,
      toStatus: "cancelled",
      actor: "customer",
      note: null,
      createdAt: now,
    },
  ];
  return { ok: true };
}

export function orderToCartItems(order: TrackedOrder): CartItem[] {
  return order.items.map((it) => ({
    localId: crypto.randomUUID(),
    productId: it.productId ?? "",
    productSizeId: it.productSizeId ?? "",
    mode: it.mode,
    ...(it.designId ? { designId: it.designId } : {}),
    design: it.design,
    optionIds: Object.fromEntries(
      it.options.map((o) => [o.groupId, o.optionId]),
    ),
    quantity: it.quantity,
  }));
}
