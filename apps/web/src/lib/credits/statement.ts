// Extrato para a tela de créditos da vendedora.
import "server-only";
import { schema, withStore } from "@capaki/db";
import {
  CREDIT_ENTRY_LABELS,
  type CreditEntryKind,
  findCreditPack,
} from "@capaki/domain";
import { desc, eq, inArray } from "drizzle-orm";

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
    const sources = new Map(
      paymentIds.length
        ? (
            await tx
              .select({
                id: payments.id,
                source: payments.source,
                packKey: payments.packKey,
              })
              .from(payments)
              .where(inArray(payments.id, paymentIds))
          ).map((p) => [p.id, p])
        : [],
    );
    return rows.map((r) => {
      const paid = r.paymentId ? sources.get(r.paymentId) : undefined;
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
        label:
          r.kind === "purchase" && paid
            ? purchaseLabel(paid.source, paid.packKey)
            : CREDIT_ENTRY_LABELS[r.kind],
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

/** Compra no extrato pela origem do pagamento (§5.4, §5.5). */
function purchaseLabel(
  source: "checkout" | "subscription" | "auto_renewal",
  packKey: string,
): string {
  const name = findCreditPack(packKey)?.name ?? packKey;
  switch (source) {
    case "auto_renewal":
      return `Mensalidade do plano ${name}`;
    case "subscription":
      return `Plano ${name} (pago na hora)`;
    case "checkout":
      return "Créditos avulsos";
  }
}
