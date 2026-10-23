// Núcleo do catálogo de capas, compartilhado entre o web (Next) e o worker. Sem dependências do Next.
// Dono: módulo "capas e upload".
import { and, asc, eq, sql } from "drizzle-orm";
import type { DpiSize } from "./art-dpi";
import type { Db, Tx } from "./client";
import { designs, productSizes, products } from "./schema";

/** Conexão de sistema (worker) ou transação de loja (`withStore`). */
export type DbOrTx = Db | Tx;

export interface SyncDesignsResult {
  /** Linhas novas ou reativadas. */
  activated: number;
  /** Modelos que deixaram de estar disponíveis (capa removida do produto, produto inativo...). */
  deactivated: number;
}

/**
 * Garante um modelo pronto (`designs`) para cada capa pronta (`usage = 'cover'`) × produto ativo onde
 * ela está disponível (`cover_arts.product_ids` null = todos). Idempotente.
 *
 * `designs.active` é derivado da disponibilidade: modelos de combinações que deixaram de valer são
 * desativados (não apagados), preservando ajustes de enquadramento, layout e destaque caso a capa volte.
 *
 * Chamar após: processar capas (worker), mudar disponibilidade/apagar capas, criar/ativar/desativar produtos.
 */
export async function syncDesigns(
  db: DbOrTx,
  storeId: string,
): Promise<SyncDesignsResult> {
  const activated = await db.execute(sql`
    insert into designs (store_id, product_id, cover_art_id, active)
    select a.store_id, p.id, a.id, true
    from cover_arts a
    join products p on p.store_id = a.store_id
    where a.store_id = ${storeId}
      and a.status = 'ready'
      and a.usage = 'cover'
      and p.active
      and (a.product_ids is null or p.id = any(a.product_ids))
    on conflict (product_id, cover_art_id)
      do update set active = true, updated_at = now()
      where designs.active = false
    returning designs.id
  `);
  const deactivated = await db.execute(sql`
    update designs d set active = false, updated_at = now()
    where d.store_id = ${storeId}
      and d.active
      and not exists (
        select 1
        from cover_arts a
        join products p on p.store_id = a.store_id
        where a.id = d.cover_art_id
          and p.id = d.product_id
          and a.status = 'ready'
          and a.usage = 'cover'
          and p.active
          and (a.product_ids is null or p.id = any(a.product_ids))
      )
    returning d.id
  `);
  return { activated: activated.length, deactivated: deactivated.length };
}

/** Tamanhos ativos de produtos ativos da loja, no formato usado pelos cálculos de DPI. */
export async function listDpiSizes(
  db: DbOrTx,
  storeId: string,
): Promise<DpiSize[]> {
  const rows = await db
    .select({
      sizeId: productSizes.id,
      sizeLabel: productSizes.label,
      productId: products.id,
      productName: products.name,
      printSpec: productSizes.printSpec,
    })
    .from(productSizes)
    .innerJoin(products, eq(products.id, productSizes.productId))
    .where(
      and(
        eq(productSizes.storeId, storeId),
        eq(productSizes.active, true),
        eq(products.active, true),
      ),
    )
    .orderBy(asc(products.position), asc(productSizes.position));
  return rows;
}

export { designs };
