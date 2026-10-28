// Dados da loja usados pelo painel (layout, início, primeiro uso). Sempre via withStore (RLS).
import "server-only";
import { getSystemDb, schema, withStore } from "@capaki/db";
import type { OnboardingState } from "@capaki/db/schema";
import type { OrderStatus } from "@capaki/domain";
import { signedGetUrl } from "@capaki/storage";
import { count, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import type { Store } from "@/lib/auth/session";
import { mergeOnboarding, NO_FACTS } from "./onboarding";

export type { OnboardingState };

/** Etapas do primeiro uso: o que foi marcado + o que já existe na loja. Memorizado por requisição. */
export const getOnboardingState = cache(
  async (store: Store): Promise<OnboardingState> => {
    const facts = await withStore(store.id, async (tx) => {
      const [products] = await tx
        .select({ n: count() })
        .from(schema.products)
        .where(eq(schema.products.storeId, store.id));
      const [layouts] = await tx
        .select({ n: count() })
        .from(schema.products)
        .where(
          sql`${schema.products.storeId} = ${store.id} and jsonb_array_length(${schema.products.defaultTextLayout}) > 0`,
        );
      const kinds = await tx
        .selectDistinct({ kind: schema.materials.kind })
        .from(schema.materials)
        .where(eq(schema.materials.storeId, store.id));
      const [arts] = await tx
        .select({ n: count() })
        .from(schema.coverArts)
        .where(eq(schema.coverArts.storeId, store.id));
      return {
        hasStore: true,
        hasMaterials:
          kinds.some((k) => k.kind === "size") &&
          kinds.some((k) => k.kind === "cover_type"),
        hasProduct: (products?.n ?? 0) > 0,
        hasCovers: (arts?.n ?? 0) > 0,
        hasLayout: (layouts?.n ?? 0) > 0,
      };
    });
    return mergeOnboarding(store.onboarding, facts);
  },
);

/** Marca etapas do primeiro uso como feitas (mescla com o que já foi salvo). */
export async function markOnboarding(
  storeId: string,
  patch: Partial<OnboardingState>,
): Promise<void> {
  await withStore(storeId, async (tx) => {
    const [row] = await tx
      .select({ onboarding: schema.stores.onboarding })
      .from(schema.stores)
      .where(eq(schema.stores.id, storeId));
    const merged = mergeOnboarding(row?.onboarding, {
      ...NO_FACTS,
      hasStore: true,
    });
    await tx
      .update(schema.stores)
      .set({ onboarding: { ...merged, ...patch } })
      .where(eq(schema.stores.id, storeId));
  });
}

/** Créditos que a vendedora pode usar agora (saldo − reservado). */
export function availableCredits(store: Store): number {
  return store.creditBalance - store.creditReserved;
}

/** URL temporária para mostrar uma imagem privada (avatar, banner, fotos de opções). */
export async function imageUrl(
  key: string | null | undefined,
): Promise<string | null> {
  if (!key) return null;
  try {
    return await signedGetUrl(key, 3600);
  } catch {
    return null;
  }
}

/** Contagem de pedidos por status (para o início). */
export async function orderCounts(
  storeId: string,
  statuses: OrderStatus[],
): Promise<Partial<Record<OrderStatus, number>>> {
  const rows = await withStore(storeId, (tx) =>
    tx
      .select({ status: schema.orders.status, n: count() })
      .from(schema.orders)
      .where(inArray(schema.orders.status, statuses))
      .groupBy(schema.orders.status),
  );
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

/** WhatsApp informado no cadastro (pré-preenche a loja). Conexão de sistema: tabela do auth. */
export async function signupWhatsapp(userId: string): Promise<string | null> {
  const [row] = await getSystemDb()
    .select({ whatsapp: schema.user.whatsapp })
    .from(schema.user)
    .where(eq(schema.user.id, userId));
  return row?.whatsapp ?? null;
}
