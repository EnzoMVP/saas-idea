// Cupons de criadoras (§5.4.2, §9): cadastro e ranking de desempenho (qual criadora traz mais compras).
import { BadgePercent, Store, Ticket, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CouponForm } from "@/components/admin/coupon-form";
import {
  EmptyState,
  PageHeader,
  SectionCard,
  StatCard,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  COUPON_PERIODS,
  type CouponPeriod,
  listCouponStats,
} from "@/lib/admin/coupons";
import { formatBRL, formatDateTime, formatInt } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { cn } from "@/lib/utils";
import { setCouponActiveAction } from "./actions";

export const metadata: Metadata = { title: "Cupons" };

function parsePeriod(raw: string | string[] | undefined): CouponPeriod {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return COUPON_PERIODS.find((p) => p.key === v)?.key ?? "30d";
}

export default async function AdminCouponsPage({
  searchParams,
}: PageProps<"/admin/cupons">) {
  await assertAdmin();
  const period = parsePeriod((await searchParams).periodo);
  const rows = await listCouponStats(period);
  const purchases = rows.reduce((n, r) => n + r.purchases, 0);
  const revenue = rows.reduce((n, r) => n + r.revenueCents, 0);
  const stores = rows.reduce((n, r) => n + r.stores, 0);
  const leader = rows[0] && rows[0].purchases > 0 ? rows[0] : null;
  const periodLabel =
    COUPON_PERIODS.find((p) => p.key === period)?.label.toLowerCase() ?? "";

  return (
    <>
      <PageHeader
        title="Cupons de criadoras"
        description="Na primeira compra, o cupom dá +10 créditos em qualquer pacote. Aqui você vê qual criadora está trazendo mais vendedoras."
      />

      <nav aria-label="Período" className="-mx-1 overflow-x-auto">
        <ul className="flex gap-1.5 px-1">
          {COUPON_PERIODS.map((p) => (
            <li key={p.key}>
              <Link
                href={`/admin/cupons?periodo=${p.key}`}
                aria-current={p.key === period ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap",
                  p.key === period
                    ? "bg-foreground text-background"
                    : "bg-background ring-1 ring-foreground/10",
                )}
              >
                {p.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Compras com cupom"
          value={formatInt(purchases)}
          hint={periodLabel}
          icon={Ticket}
          tone="primary"
        />
        <StatCard
          label="Receita com cupom"
          value={formatBRL(revenue)}
          icon={TrendingUp}
        />
        <StatCard
          label="Lojas criadas"
          value={formatInt(stores)}
          icon={Store}
        />
        <StatCard
          label="Cupom que mais vende"
          value={leader ? leader.code : "—"}
          hint={
            leader
              ? `${leader.creatorName} · ${formatInt(leader.purchases)} ${leader.purchases === 1 ? "compra" : "compras"}`
              : "Nenhuma compra no período"
          }
          icon={BadgePercent}
        />
      </div>

      <SectionCard
        title="Ranking"
        description="Compras aprovadas com o cupom no período (estornos ficam de fora). Toque no cupom para ver quem comprou."
      >
        {rows.length === 0 ? (
          <EmptyState>Nenhum cupom ainda. Crie o primeiro abaixo.</EmptyState>
        ) : (
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Cupom</TableHead>
                  <TableHead>Criadora</TableHead>
                  <TableHead className="text-right">Compras</TableHead>
                  <TableHead className="text-right">Receita</TableHead>
                  <TableHead className="text-right">Lojas</TableHead>
                  <TableHead className="text-right">Aguardando</TableHead>
                  <TableHead>Última compra</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow
                    key={r.id}
                    className={cn(!r.active && "text-muted-foreground")}
                  >
                    <TableCell className="tabular-nums">{i + 1}</TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/cupons/${r.code}`}
                        className="font-semibold tracking-wide text-primary underline-offset-4 hover:underline"
                      >
                        {r.code}
                      </Link>
                      {r.active ? null : (
                        <Badge variant="secondary" className="ml-2">
                          Desativado
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="min-w-36">{r.creatorName}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatInt(r.purchases)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(r.revenueCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(r.stores)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(r.pending)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(r.lastPurchaseAt)}
                    </TableCell>
                    <TableCell>
                      <form action={setCouponActiveAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input
                          type="hidden"
                          name="active"
                          value={r.active ? "0" : "1"}
                        />
                        <button
                          type="submit"
                          className="h-9 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {r.active ? "Desativar" : "Reativar"}
                        </button>
                      </form>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Novo cupom"
        description="Letras maiúsculas e números (o que a pessoa digitar vira maiúsculo). O código não muda depois de criado; dá para desativar."
      >
        <CouponForm />
      </SectionCard>
    </>
  );
}
