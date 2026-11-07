import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  PageHeader,
  PaymentStatusBadge,
} from "@/components/admin/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBRL, formatDateTime, formatInt } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { PAYMENT_STATUS_LABELS } from "@/lib/admin/labels";
import {
  listPayments,
  PAYMENT_STATUSES,
  type PaymentStatus,
} from "@/lib/admin/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pagamentos" };

function parseStatus(raw: string | string[] | undefined): PaymentStatus | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return PAYMENT_STATUSES.find((s) => s === v) ?? null;
}

export default async function AdminPaymentsPage({
  searchParams,
}: PageProps<"/admin/pagamentos">) {
  await assertAdmin();
  const status = parseStatus((await searchParams).status);
  const rows = await listPayments(status);
  const filters: Array<{ key: PaymentStatus | null; label: string }> = [
    { key: null, label: "Todos" },
    ...PAYMENT_STATUSES.map((s) => ({
      key: s,
      label: PAYMENT_STATUS_LABELS[s],
    })),
  ];

  return (
    <>
      <PageHeader
        title="Pagamentos"
        description="Compras de créditos pelo Mercado Pago (últimos 200)."
      />
      <nav aria-label="Filtrar por status" className="-mx-1 overflow-x-auto">
        <ul className="flex gap-1.5 px-1">
          {filters.map((f) => {
            const active = f.key === status;
            return (
              <li key={f.label}>
                <Link
                  href={
                    f.key
                      ? `/admin/pagamentos?status=${f.key}`
                      : "/admin/pagamentos"
                  }
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center rounded-full border px-3 text-sm whitespace-nowrap",
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {rows.length === 0 ? (
        <EmptyState>Nenhum pagamento.</EmptyState>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Data</TableHead>
                <TableHead>Loja</TableHead>
                <TableHead>Pacote</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4">ID Mercado Pago</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-4 whitespace-nowrap text-muted-foreground">
                    {formatDateTime(p.createdAt)}
                  </TableCell>
                  <TableCell>
                    {p.storeId ? (
                      <Link
                        href={`/admin/lojas/${p.storeId}`}
                        className="hover:underline"
                      >
                        {p.storeName ?? "Loja removida"}
                      </Link>
                    ) : (
                      // Primeira compra (§5.4.1): a loja ainda não foi criada.
                      <span className="text-muted-foreground">
                        Loja ainda não criada
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{formatInt(p.credits)} créditos</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBRL(p.amountCents)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={p.status} />
                  </TableCell>
                  <TableCell className="pr-4 font-mono text-xs text-muted-foreground">
                    {p.providerPaymentId ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
