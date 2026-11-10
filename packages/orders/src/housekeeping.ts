// Retenção e prazos (§5.2, §7): expiração de pendentes, aviso de expiração, limpeza de arquivos.
// Rodam no worker com a conexão de sistema (varrem todas as lojas).

import { getSystemDb, schema } from "@capaki/db";
import { EXPIRY_WARNING_HOURS, PENDING_STATUSES } from "@capaki/domain";
import type { CoverDesign } from "@capaki/print-engine";
import { deletePrefix, keys } from "@capaki/storage";
import { and, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { isOrdersError } from "./errors";
import { dispatchJobs, job, type QueuedJob } from "./jobs";
import { transitionOrder } from "./transitions";

const { orders, customerUploads, storeSlugRedirects, leads } = schema;

/** Contato deixado antes do cadastro (§5.4.1): apagado depois de 12 meses sem nova interação (Política de Privacidade). */
export const LEAD_RETENTION_DAYS = 365;

/** Prefixo de todos os arquivos de uma imagem da cliente. */
export function customerUploadPrefix(
  storeId: string,
  uploadId: string,
): string {
  return `${keys.storePrefix(storeId)}/customer-uploads/${uploadId}/`;
}

/** O PDF pode ser refeito depois da limpeza? Só se nenhum item depende de imagem da cliente. */
export function canRenderWithoutCustomerUploads(
  items: readonly { design: CoverDesign }[],
): boolean {
  return items.every((i) => i.design.background.kind !== "upload");
}

/** Pendentes há mais de 7 dias → expirado (libera a reserva e apaga imagens da cliente). */
export async function expireDueOrders(now: Date = new Date()): Promise<number> {
  const db = getSystemDb();
  const due = await db
    .select({ id: orders.id, storeId: orders.storeId })
    .from(orders)
    .where(
      and(
        inArray(orders.status, [...PENDING_STATUSES]),
        lte(orders.expiresAt, now),
      ),
    );
  let expired = 0;
  for (const o of due) {
    try {
      const res = await db.transaction((tx) =>
        transitionOrder(tx, {
          storeId: o.storeId,
          orderId: o.id,
          to: "expired",
          actor: "system",
          actorId: "system",
          note: "7 dias sem aprovação",
          now,
        }),
      );
      await dispatchJobs(res.jobs);
      expired++;
    } catch (err) {
      // Mudou de status no meio do caminho (aprovado/cancelado): ignora.
      if (!isOrdersError(err)) throw err;
    }
  }
  return expired;
}

/** Avisa a vendedora 1 dia antes de um pedido expirar (uma vez por pedido). */
export async function warnExpiringOrders(
  now: Date = new Date(),
): Promise<number> {
  const limit = new Date(now.getTime() + EXPIRY_WARNING_HOURS * 3600 * 1000);
  const warned = await getSystemDb()
    .update(orders)
    .set({ expiryWarnedAt: now })
    .where(
      and(
        inArray(orders.status, [...PENDING_STATUSES]),
        isNull(orders.expiryWarnedAt),
        gt(orders.expiresAt, now),
        lte(orders.expiresAt, limit),
      ),
    )
    .returning({ id: orders.id, storeId: orders.storeId });
  const jobs: QueuedJob[] = warned.map((o) =>
    job("notify.seller", {
      storeId: o.storeId,
      kind: "order_expiring",
      orderId: o.id,
    }),
  );
  await dispatchJobs(jobs);
  return warned.length;
}

/**
 * Apaga os arquivos pesados de um pedido encerrado/entregue: imagens da cliente e PDFs.
 * Mantém o registro e a miniatura (§7).
 */
export async function purgeOrderFiles(
  storeId: string,
  orderId: string,
): Promise<{ uploads: number; objects: number }> {
  const db = getSystemDb();
  const uploads = await db
    .select({ id: customerUploads.id })
    .from(customerUploads)
    .where(
      and(
        eq(customerUploads.storeId, storeId),
        eq(customerUploads.orderId, orderId),
      ),
    );
  let objects = 0;
  for (const u of uploads)
    objects += await deletePrefix(customerUploadPrefix(storeId, u.id));
  objects += await deletePrefix(keys.orderPrefix(storeId, orderId));
  if (uploads.length > 0)
    await db.delete(customerUploads).where(
      inArray(
        customerUploads.id,
        uploads.map((u) => u.id),
      ),
    );
  await db
    .update(orders)
    .set({ pdfKey: null, pdfGeneratedAt: null })
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
  return { uploads: uploads.length, objects };
}

/** Imagens de rascunho abandonadas (sem pedido), redirecionamentos de slug vencidos e contatos antigos. */
export async function cleanupExpired(
  now: Date = new Date(),
): Promise<{ uploads: number; redirects: number; leads: number }> {
  const db = getSystemDb();
  // Apaga a linha primeiro (atômico com a condição "sem pedido"); depois os arquivos.
  // Assim uma imagem que entrou num pedido durante a limpeza nunca perde o arquivo.
  const drafts = await db
    .delete(customerUploads)
    .where(
      and(isNull(customerUploads.orderId), lte(customerUploads.expiresAt, now)),
    )
    .returning({ id: customerUploads.id, storeId: customerUploads.storeId });
  for (const d of drafts)
    await deletePrefix(customerUploadPrefix(d.storeId, d.id));
  const redirects = await db
    .delete(storeSlugRedirects)
    .where(lte(storeSlugRedirects.expiresAt, now))
    .returning({ oldSlug: storeSlugRedirects.oldSlug });
  const oldLeads = await db
    .delete(leads)
    .where(
      lte(
        leads.updatedAt,
        new Date(now.getTime() - LEAD_RETENTION_DAYS * 86_400_000),
      ),
    )
    .returning({ id: leads.id });
  return {
    uploads: drafts.length,
    redirects: redirects.length,
    leads: oldLeads.length,
  };
}
