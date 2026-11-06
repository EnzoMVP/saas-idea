// Extrato para a tela de créditos da vendedora.
import "server-only";
import { schema, withStore } from "@capaki/db";
import { CREDIT_ENTRY_LABELS, type CreditEntryKind } from "@capaki/domain";
import { and, desc, eq, inArray } from "drizzle-orm";

const { creditLedger, orders, payments } = schema;

export interface StatementEntry {
  id: string;
  kind: CreditEntryKind;
  label: string;
  /** Texto curto sob o rótulo: pedido, pacote, motivo. */
  detail: string | null;
  /** Variação no disponível (o que a vendedora sente): reserva −n, liberação +n, compra +n. */
  availableDelta: number;
  balanceAfter: number;
  availableAfter: number;
  orderId: string | null;
  createdAt: Date;
}

export async function getStatement(
  storeId: string,
  limit = 50,
): Promise<StatementEntry[]> {
  return withStore(storeId, async (tx) => {
    const rows = await tx
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.storeId, storeId))
      .orderBy(desc(creditLedger.createdAt))
      .limit(limit);
    const orderIds = [
      ...new Set(rows.flatMap((r) => (r.orderId ? [r.orderId] : []))),
    ];
    const numbers = new Map(
      orderIds.length
        ? (
            await tx
              .select({ id: orders.id, number: orders.number })
              .from(orders)
              .where(inArray(orders.id, orderIds))
          ).map((o) => [o.id, o.number])
        : [],
    );
    const paymentIds = [
      ...new Set(rows.flatMap((r) => (r.paymentId ? [r.paymentId] : []))),
    ];
    const renewals = new Set(
      paymentIds.length
        ? (
            await tx
              .select({ id: payments.id })
              .from(payments)
              .where(
                and(
                  inArray(payments.id, paymentIds),
                  eq(payments.source, "auto_renewal"),
                ),
              )
          ).map((p) => p.id)
        : [],
    );
    return rows.map((r) => {
      const renewal = r.paymentId !== null && renewals.has(r.paymentId);
      const n = r.orderId ? numbers.get(r.orderId) : undefined;
      const detail =
        r.kind === "manual_adjustment"
          ? r.reason
          : n !== undefined
            ? `Pedido #${n}`
            : r.kind === "purchase"
              ? `${r.balanceDelta} créditos`
              : null;
      return {
        id: r.id,
        kind: r.kind,
        label: renewal ? "Renovação automática" : CREDIT_ENTRY_LABELS[r.kind],
        detail,
        availableDelta: r.balanceDelta - r.reservedDelta,
        balanceAfter: r.balanceAfter,
        availableAfter: r.balanceAfter - r.reservedAfter,
        orderId: r.orderId,
        createdAt: r.createdAt,
      };
    });
  });
}
