// Encerramento da conta da vendedora (§7): sai do ar na hora, reabre em até 30 dias, depois tudo
// é apagado (banco, arquivos no armazenamento e a usuária do Better Auth). As compras de créditos
// ficam guardadas à parte por obrigação fiscal (5 anos).

import { getSystemDb, schema, withStore } from "@capaki/db";
import {
  accountDeletionCutoff,
  accountDeletionDueAt,
  canReopenAccount,
  paymentRecordPurgeCutoff,
} from "@capaki/domain";
import { deletePrefix, keys } from "@capaki/storage";
import { and, eq, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import { OrdersError } from "./errors";
import { cancelStoreSubscriptionQuietly } from "./subscription";

const { stores, payments, archivedPayments, user } = schema;

/** Prefixo de TODOS os arquivos da loja no armazenamento (com a barra: não pega outra loja). */
export function storeFilesPrefix(storeId: string): string {
  return `${keys.storePrefix(storeId)}/`;
}

function isAdminRole(role: string | null): boolean {
  return (role ?? "")
    .split(",")
    .map((r) => r.trim())
    .includes("admin");
}

export interface AccountClosure {
  closedAt: Date;
  deletionDueAt: Date;
}

/** Vendedora encerra a conta: a loja sai do ar já; exclusão definitiva em 30 dias. */
export async function closeStoreAccount(input: {
  storeId: string;
  now?: Date;
}): Promise<AccountClosure> {
  const now = input.now ?? new Date();
  const [row] = await withStore(input.storeId, (tx) =>
    tx
      .update(stores)
      .set({ closedAt: now })
      .where(and(eq(stores.id, input.storeId), isNull(stores.closedAt)))
      .returning({ closedAt: stores.closedAt }),
  );
  if (!row?.closedAt)
    throw new OrdersError("invalid_input", "A conta já está encerrada.");
  // Loja fora do ar: nenhuma mensalidade nova (ao reabrir, a vendedora assina de novo).
  await cancelStoreSubscriptionQuietly(input.storeId);
  return {
    closedAt: row.closedAt,
    deletionDueAt: accountDeletionDueAt(row.closedAt),
  };
}

/** Reabre a conta encerrada (só dentro dos 30 dias). A loja volta ao ar (se não estiver suspensa). */
export async function reopenStoreAccount(input: {
  storeId: string;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  await withStore(input.storeId, async (tx) => {
    const [store] = await tx
      .select({ closedAt: stores.closedAt })
      .from(stores)
      .where(eq(stores.id, input.storeId))
      .for("update");
    if (!store) throw new OrdersError("not_found", "Loja não encontrada.");
    if (!store.closedAt)
      throw new OrdersError("invalid_input", "A conta não está encerrada.");
    if (!canReopenAccount(store.closedAt, now))
      throw new OrdersError(
        "invalid_input",
        "O prazo de 30 dias para reabrir a conta já passou.",
      );
    await tx
      .update(stores)
      .set({ closedAt: null })
      .where(eq(stores.id, input.storeId));
  });
}

export interface StoreDeletion {
  storeId: string;
  objects: number;
  archivedPayments: number;
  userDeleted: boolean;
}

/**
 * Apaga uma loja de vez: arquivos no armazenamento, compras de créditos para o arquivo fiscal,
 * a linha da loja (as FKs apagam em cascata todo o resto) e a usuária, se não tiver outra loja
 * e não for admin da plataforma. Use em qualquer caminho que apague loja.
 * `onlyIfClosedBefore`: só apaga se a loja ainda estiver encerrada até esse instante (varredura).
 */
export async function deleteStoreCompletely(
  storeId: string,
  opts: { onlyIfClosedBefore?: Date } = {},
): Promise<StoreDeletion | null> {
  const db = getSystemDb();
  const closedFilter = opts.onlyIfClosedBefore
    ? and(
        isNotNull(stores.closedAt),
        lte(stores.closedAt, opts.onlyIfClosedBefore),
      )
    : undefined;
  const [store] = await db
    .select()
    .from(stores)
    .where(and(eq(stores.id, storeId), closedFilter));
  if (!store) return null;

  // A assinatura no Mercado Pago não pode sobreviver à loja (cobraria sem loja).
  await cancelStoreSubscriptionQuietly(storeId);

  // Arquivos primeiro: se o armazenamento falhar, a loja continua no banco e a próxima varredura tenta de novo.
  let objects = await deletePrefix(storeFilesPrefix(storeId));

  const result = await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ name: user.name, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.id, store.ownerUserId));
    const kept = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.storeId, storeId),
          or(
            ne(payments.status, "pending"),
            isNotNull(payments.providerPaymentId),
          ),
        ),
      );
    // Condicional: se foi reaberta no meio do caminho, nada é apagado.
    const deleted = await tx
      .delete(stores)
      .where(and(eq(stores.id, storeId), closedFilter))
      .returning({ id: stores.id });
    if (deleted.length === 0) return null;
    if (kept.length > 0)
      await tx
        .insert(archivedPayments)
        .values(
          kept.map((p) => ({
            id: p.id,
            storeId,
            storeName: store.name,
            storeSlug: store.slug,
            ownerUserId: store.ownerUserId,
            ownerName: owner?.name ?? null,
            ownerEmail: owner?.email ?? null,
            packKey: p.packKey,
            credits: p.credits,
            amountCents: p.amountCents,
            provider: p.provider,
            providerPaymentId: p.providerPaymentId,
            status: p.status,
            raw: p.raw,
            paymentCreatedAt: p.createdAt,
            approvedAt: p.approvedAt,
          })),
        )
        .onConflictDoNothing();
    // A usuária vai junto se não tiver outra loja; admin da plataforma nunca é apagada aqui.
    let userDeleted = false;
    const others = await tx
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.ownerUserId, store.ownerUserId));
    if (owner && others.length === 0 && !isAdminRole(owner.role)) {
      const gone = await tx
        .delete(user)
        .where(eq(user.id, store.ownerUserId))
        .returning({ id: user.id });
      userDeleted = gone.length > 0;
    }
    return { archivedPayments: kept.length, userDeleted };
  });
  if (!result) return null;

  // Segunda passada: algo que uma tarefa em andamento tenha gravado entre a primeira limpeza e o delete.
  objects += await deletePrefix(storeFilesPrefix(storeId));
  return { storeId, objects, ...result };
}

/** Varredura diária: lojas encerradas há 30 dias ou mais; e registros fiscais com mais de 5 anos. */
export async function deleteClosedStores(now: Date = new Date()): Promise<{
  stores: StoreDeletion[];
  purgedPaymentRecords: number;
}> {
  const db = getSystemDb();
  const cutoff = accountDeletionCutoff(now);
  const due = await db
    .select({ id: stores.id })
    .from(stores)
    .where(and(isNotNull(stores.closedAt), lte(stores.closedAt, cutoff)));
  const deleted: StoreDeletion[] = [];
  for (const s of due) {
    try {
      const res = await deleteStoreCompletely(s.id, {
        onlyIfClosedBefore: cutoff,
      });
      if (res) deleted.push(res);
    } catch (err) {
      // Uma loja com problema não impede as outras; a próxima varredura tenta de novo.
      console.error(`[contas] falha ao apagar a loja ${s.id}`, err);
    }
  }
  const purged = await db
    .delete(archivedPayments)
    .where(
      lte(archivedPayments.paymentCreatedAt, paymentRecordPurgeCutoff(now)),
    )
    .returning({ id: archivedPayments.id });
  return { stores: deleted, purgedPaymentRecords: purged.length };
}
