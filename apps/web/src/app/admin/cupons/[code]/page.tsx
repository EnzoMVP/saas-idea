// Um cupom de criadora (§5.4.2): todas as compras feitas com ele.
import { findCreditPack, isValidCouponCode } from "@capaki/domain";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  EmptyState,
  PageHeader,
  PaymentStatusBadge,
  StatCard,
} from "@/components/admin/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getCoupon, listCouponPurchases } from "@/lib/admin/coupons";
import { formatBRL, formatDateTime, formatInt } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";

export async function generateMetadata({
  params,
}: PageProps<"/admin/cupons/[code]">): Promise<Metadata> {
  return { title: `Cupom ${(await params).code}` };
}

export default async function AdminCouponPage({
  params,
}: PageProps<"/admin/cupons/[code]">) {
  await assertAdmin();
  const { code } = await params;
  if (!isValidCouponCode(code)) notFound();
  const coupon = await getCoupon(code);
  if (!coupon) notFound();
  const rows = await listCouponPurchases(code);
  const approved = rows.filter((r) => r.status === "approved");

  return (
    <>
      <Link
        href="/admin/cupons"
        className="inline-flex h-9 items-center gap-1 self-start text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Cupons
      </Link>
      <PageHeader
        title={<span className="tracking-wide">{coupon.code}</span>}
        description={`${coupon.creatorName} · +${coupon.bonusCredits} créditos na primeira compra · ${coupon.active ? "ativo" : "desativado"} · criado em ${formatDateTime(coupon.createdAt)}`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Compras aprovadas"
          value={formatInt(approved.length)}
          tone="primary"
        />
        <StatCard
          label="Receita"
          value={formatBRL(approved.reduce((n, r) => n + r.amountCents, 0))}
        />
        <StatCard
          label="Lojas criadas"
          value={formatInt(
            new Set(approved.map((r) => r.storeId).filter(Boolean)).size,
          )}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState>Ninguém usou este cupom ainda.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Quem comprou</TableHead>
                <TableHead>Pacote</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(r.approvedAt ?? r.createdAt)}
                  </TableCell>
                  <TableCell className="min-w-40">
                    {r.storeId ? (
                      <Link
                        href={`/admin/lojas/${r.storeId}`}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {r.storeName}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">
                        Ainda sem loja
                      </span>
                    )}
                    {r.email ? (
                      <span className="block text-xs text-muted-foreground">
                        {r.email}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {findCreditPack(r.packKey)?.name ?? r.packKey} ·{" "}
                    {formatInt(r.credits)} + {formatInt(r.bonus)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBRL(r.amountCents)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={r.status} />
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
