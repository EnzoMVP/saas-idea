// Envio do pedido pela cliente (§4.2 passo 8–9, §4.6, §5.2). O captcha é verificado antes por quem
// chama (apps/web/src/lib/orders/submit.ts); aqui ficam as regras e a transação.

import { createHash, randomBytes } from "node:crypto";
import { getSystemDb, schema, withStore } from "@capaki/db";
import {
  availableCredits,
  creditsForOrder,
  decideSubmission,
  isStoreOnline,
  MAX_PENDING_PER_CUSTOMER,
  MAX_PENDING_PER_STORE,
  normalizeWhatsapp,
  orderTotalCents,
  PENDING_STATUSES,
  pendingExpiresAt,
  sellerOrderMessage,
  whatsappLink,
} from "@capaki/domain";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  cartItemSchema,
  ItemError,
  linkUploadsToOrder,
  loadCatalog,
  type ResolvedItem,
  resolveItem,
} from "./catalog";
import { job, type QueuedJob } from "./jobs";
import { lockStore, reserveCredits } from "./ledger";
import { insertOrderEvent } from "./transitions";

const { stores, orders, orderItems } = schema;

export const placeOrderSchema = z.object({
  storeSlug: z.string().min(1).max(100),
  items: z.array(cartItemSchema).min(1).max(30),
  customerName: z.string().trim().min(2).max(80),
  customerWhatsapp: z.string().min(8).max(30),
});

export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

export type PlaceOrderError =
  | "invalid_input"
  | "store_unavailable"
  | "store_not_accepting"
  | "too_many_pending"
  | "item_unavailable";

export type PlaceOrderResult =
  | {
      ok: true;
      orderId: string;
      storeId: string;
      orderNumber: number;
      trackingToken: string;
      status: "awaiting_approval" | "awaiting_credits";
      totalCents: number;
      sellerWhatsappLink: string;
    }
  | { ok: false; error: PlaceOrderError; message: string };

export interface PlaceOrderContext {
  ip: string;
  /** URL pública do app, para o link de acompanhamento. */
  appUrl: string;
  ipHashSalt?: string;
  now?: Date;
}

/** Token secreto e url-safe da página /pedido/{token} (192 bits). */
export function newTrackingToken(): string {
  return randomBytes(24).toString("base64url");
}

/** Não guardamos o IP em claro (§4.6). */
export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export function trackingUrl(appUrl: string, token: string): string {
  return `${appUrl.replace(/\/+$/, "")}/pedido/${token}`;
}

const fail = (error: PlaceOrderError, message: string) =>
  ({ ok: false, error, message }) as const;

class Abort extends Error {
  constructor(readonly result: ReturnType<typeof fail>) {
    super(result.message);
  }
}

export async function placeOrder(
  rawInput: unknown,
  ctx: PlaceOrderContext,
): Promise<{ result: PlaceOrderResult; jobs: QueuedJob[] }> {
  const parsed = placeOrderSchema.safeParse(rawInput);
  if (!parsed.success)
    return {
      result: fail(
        "invalid_input",
        "Confira os dados do pedido e tente de novo.",
      ),
      jobs: [],
    };
  const input = parsed.data;
  const whatsapp = normalizeWhatsapp(input.customerWhatsapp);
  if (!whatsapp)
    return {
      result: fail("invalid_input", "Confira o número de WhatsApp (com DDD)."),
      jobs: [],
    };

  // Resolução pública do slug: conexão de sistema (antes de saber a loja não há contexto de RLS).
  const [store] = await getSystemDb()
    .select({
      id: stores.id,
      name: stores.name,
      status: stores.status,
      closedAt: stores.closedAt,
      whatsapp: stores.whatsapp,
    })
    .from(stores)
    .where(eq(stores.slug, input.storeSlug));
  if (!store || !isStoreOnline(store))
    return {
      result: fail(
        "store_unavailable",
        "Esta loja não está disponível no momento.",
      ),
      jobs: [],
    };

  const now = ctx.now ?? new Date();
  const ipHash = hashIp(
    ctx.ip,
    ctx.ipHashSalt ?? process.env.IP_HASH_SALT ?? "",
  );
  const notAccepting = fail(
    "store_not_accepting",
    "Esta loja não está aceitando pedidos no momento. Fale com a vendedora pelo WhatsApp.",
  );

  try {
    const placed = await withStore(store.id, async (tx) => {
      const catalog = await loadCatalog(tx, store.id, input.items);
      let resolved: ResolvedItem[];
      try {
        resolved = input.items.map((item) => resolveItem(catalog, item));
      } catch (err) {
        if (err instanceof ItemError)
          throw new Abort(fail(err.code, err.message));
        throw err;
      }
      const needed = creditsForOrder(resolved);
      const totalCents = orderTotalCents(resolved);

      // A partir daqui a loja fica travada: número, limites e saldo são decididos sem corrida.
      const locked = await lockStore(tx, store.id);

      const pending = inArray(orders.status, [...PENDING_STATUSES]);
      const [counts] = await tx
        .select({
          storePending: sql<number>`count(*)::int`,
          customerPending: sql<number>`count(*) filter (where ${or(
            eq(orders.customerWhatsapp, whatsapp),
            eq(orders.customerIpHash, ipHash),
          )})::int`,
          heldItems: sql<number>`coalesce(sum(${orders.creditsRequired}) filter (where ${orders.status} = 'awaiting_credits'), 0)::int`,
        })
        .from(orders)
        .where(and(eq(orders.storeId, store.id), pending));
      const c = counts ?? { storePending: 0, customerPending: 0, heldItems: 0 };
      if (c.customerPending >= MAX_PENDING_PER_CUSTOMER)
        throw new Abort(
          fail(
            "too_many_pending",
            "Você já tem pedidos aguardando a vendedora. Fale com ela pelo WhatsApp antes de enviar outro.",
          ),
        );
      if (c.storePending >= MAX_PENDING_PER_STORE)
        throw new Abort(notAccepting);

      const decision = decideSubmission({
        available: availableCredits(locked),
        needed,
        heldItems: c.heldItems,
      });
      if (decision === "reject") throw new Abort(notAccepting);
      const status =
        decision === "reserve" ? "awaiting_approval" : "awaiting_credits";

      const [numbered] = await tx
        .update(stores)
        .set({ nextOrderNumber: sql`${stores.nextOrderNumber} + 1` })
        .where(eq(stores.id, store.id))
        .returning({ number: sql<number>`${stores.nextOrderNumber} - 1` });
      if (!numbered) throw new Error("falha ao numerar o pedido");

      const trackingToken = newTrackingToken();
      const [order] = await tx
        .insert(orders)
        .values({
          storeId: store.id,
          number: numbered.number,
          status,
          customerName: input.customerName,
          customerWhatsapp: whatsapp,
          customerIpHash: ipHash,
          trackingToken,
          totalCents,
          creditsRequired: needed,
          hasLowResWarning: resolved.some((r) => r.lowRes),
          submittedAt: now,
          statusChangedAt: now,
          expiresAt: pendingExpiresAt(now),
        })
        .returning({ id: orders.id });
      if (!order) throw new Error("falha ao gravar o pedido");

      const items = await tx
        .insert(orderItems)
        .values(
          resolved.map((r, position) => ({
            storeId: store.id,
            orderId: order.id,
            position,
            productId: r.productId,
            productSizeId: r.productSizeId,
            designId: r.designId,
            mode: r.mode,
            productName: r.productName,
            sizeLabel: r.sizeLabel,
            printSpec: r.printSpec,
            unitPriceCents: r.unitPriceCents,
            quantity: r.quantity,
            design: r.design,
            options: r.options,
            effectiveDpi: r.effectiveDpi,
            lowRes: r.lowRes,
          })),
        )
        .returning({ id: orderItems.id });

      const linked = await linkUploadsToOrder(
        tx,
        store.id,
        order.id,
        resolved.flatMap((r) => r.uploadIds),
      );
      if (!linked)
        throw new Abort(
          fail(
            "item_unavailable",
            "A imagem enviada já foi usada em outro pedido. Envie a imagem de novo.",
          ),
        );

      const jobs: QueuedJob[] = items.map((i) =>
        job("order-item.thumbnail", { storeId: store.id, orderItemId: i.id }),
      );
      if (status === "awaiting_approval") {
        const moved = await reserveCredits(
          tx,
          store.id,
          order.id,
          needed,
          "customer",
        );
        if (moved.lowBalanceAlert)
          jobs.push(
            job("notify.seller", { storeId: store.id, kind: "low_balance" }),
          );
      }
      await insertOrderEvent(tx, {
        storeId: store.id,
        orderId: order.id,
        from: null,
        to: status,
        actor: "customer",
      });
      jobs.push(
        job("notify.seller", {
          storeId: store.id,
          kind: status === "awaiting_approval" ? "order_new" : "order_held",
          orderId: order.id,
        }),
      );
      return {
        orderId: order.id,
        number: numbered.number,
        trackingToken,
        status,
        totalCents,
        resolved,
        jobs,
      } as const;
    });

    const link = trackingUrl(ctx.appUrl, placed.trackingToken);
    return {
      result: {
        ok: true,
        orderId: placed.orderId,
        storeId: store.id,
        orderNumber: placed.number,
        trackingToken: placed.trackingToken,
        status: placed.status,
        totalCents: placed.totalCents,
        sellerWhatsappLink: whatsappLink(
          store.whatsapp,
          sellerOrderMessage({
            orderNumber: placed.number,
            items: placed.resolved,
            totalCents: placed.totalCents,
            trackingUrl: link,
          }),
        ),
      },
      jobs: placed.jobs,
    };
  } catch (err) {
    if (err instanceof Abort) return { result: err.result, jobs: [] };
    throw err;
  }
}
