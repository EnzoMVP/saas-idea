import {
  BookCheck,
  Coins,
  Inbox,
  PauseCircle,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, StatCard } from "@/components/admin/ui";
import { formatBRL, formatInt, formatMonth } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { getMetrics } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Números" };

export default async function AdminMetricsPage() {
  await assertAdmin();
  const m = await getMetrics();
  return (
    <>
      <PageHeader
        title="Números do mês"
        description={
          <span className="capitalize">
            {formatMonth(m.month)} (horário de Brasília)
          </span>
        }
      />
      <section
        aria-label="Receita e produção"
        className="grid gap-3 sm:grid-cols-3"
      >
        <StatCard
          tone="primary"
          icon={Wallet}
          label="Receita do mês"
          value={
            <span data-testid="metric-revenue">
              {formatBRL(m.revenueThisMonthCents)}
            </span>
          }
          hint={`${formatInt(m.approvedPaymentsThisMonth)} pagamento(s) aprovado(s) · ${formatInt(m.creditsSoldThisMonth)} créditos vendidos`}
        />
        <StatCard
          icon={BookCheck}
          label="Produtos gerados no mês"
          value={
            <span data-testid="metric-products">
              {formatInt(m.productsThisMonth)}
            </span>
          }
          hint="Itens de pedidos aprovados (= créditos consumidos)"
        />
        <StatCard
          icon={Inbox}
          label="Pedidos recebidos no mês"
          value={formatInt(m.ordersThisMonth)}
          hint={`${formatInt(m.storesWithOrdersThisMonth)} loja(s) com pedidos`}
        />
      </section>
      <section
        aria-label="Lojas"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatCard
          icon={Store}
          label="Lojas ativas"
          value={
            <span data-testid="metric-active">{formatInt(m.activeStores)}</span>
          }
          hint={`${formatInt(m.totalStores)} no total`}
        />
        <StatCard
          icon={TrendingUp}
          label="Novas no mês"
          value={formatInt(m.newStoresThisMonth)}
        />
        <StatCard
          icon={PauseCircle}
          label="Suspensas"
          value={formatInt(m.suspendedStores)}
        />
        <StatCard
          icon={Coins}
          label="Créditos em saldo"
          value={formatInt(m.creditsOutstanding)}
          hint="Soma dos saldos de todas as lojas"
        />
      </section>
      <p className="text-sm text-muted-foreground">
        Detalhes por loja em{" "}
        <Link
          href="/admin/lojas"
          className="text-primary underline underline-offset-4"
        >
          Lojas
        </Link>
        ; pagamentos do Mercado Pago em{" "}
        <Link
          href="/admin/pagamentos"
          className="text-primary underline underline-offset-4"
        >
          Pagamentos
        </Link>
        .
      </p>
    </>
  );
}
