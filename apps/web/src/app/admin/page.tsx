import { cn } from "cn";
import {
  AlertTriangle,
  BookCheck,
  Coins,
  Inbox,
  PauseCircle,
  Repeat,
  Store,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PlanUsageMeter } from "@/components/admin/plan";
import { PageHeader, StatCard } from "@/components/admin/ui";
import { formatBRL, formatInt, formatMonth } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { getMetrics, listStores } from "@/lib/admin/queries";
import {
  getSubscriptionMetrics,
  listStorePlans,
  type StorePlan,
} from "@/lib/admin/subscriptions";

export const metadata: Metadata = { title: "Números" };

export default async function AdminMetricsPage() {
  await assertAdmin();
  const [m, s, plans, stores] = await Promise.all([
    getMetrics(),
    getSubscriptionMetrics(),
    listStorePlans(),
    listStores(""),
  ]);
  const names = new Map(stores.map((st) => [st.id, st.name]));
  const attention = [...plans.values()]
    .map((p) => ({ ...p, reason: attentionReason(p) }))
    .filter((p) => p.reason !== null)
    .sort(
      (a, b) =>
        ATTENTION_ORDER[a.reason ?? "high"] -
        ATTENTION_ORDER[b.reason ?? "high"],
    );
  return (
    <>
      <PageHeader
        title="Números do mês"
        description={<span>{formatMonth(m.month)} (horário de Brasília)</span>}
      />
      <section
        aria-label="Assinaturas"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatCard
          tone="primary"
          icon={Repeat}
          label="Receita mensal recorrente"
          value={formatBRL(s.mrrCents)}
          hint={`${formatInt(s.payingCount)} assinante(s) em dia · média ${formatBRL(s.averageCents)}`}
        />
        <StatCard
          icon={UserPlus}
          label="Assinaturas novas no mês"
          value={formatInt(s.newThisMonth)}
          hint="Primeira mensalidade aprovada neste mês"
        />
        <StatCard
          icon={TrendingDown}
          label="Cancelamentos no mês"
          value={formatInt(s.cancelledThisMonth)}
          hint={
            s.churnRate === null
              ? "Taxa aparece quando houver assinantes no início do mês"
              : `Taxa de cancelamento: ${formatPercent(s.churnRate)} de ${formatInt(s.payingAtMonthStart)}`
          }
        />
        <StatCard
          icon={AlertTriangle}
          label="Cobrança recusada"
          value={formatInt(s.pastDueCount)}
          hint={`${formatBRL(s.atRiskCents)}/mês em risco (o Mercado Pago tenta de novo)`}
        />
      </section>

      <section
        aria-labelledby="para-agir"
        className="grid gap-3 rounded-xl border bg-card p-4"
      >
        <div>
          <h2 id="para-agir" className="font-semibold">
            Para agir
          </h2>
          <p className="text-sm text-muted-foreground">
            Cobrança recusada e pouco uso: risco de cancelar. Perto do limite:
            boa hora de oferecer o plano maior.
          </p>
        </div>
        {attention.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada por enquanto.</p>
        ) : (
          <ul className="divide-y">
            {attention.slice(0, 15).map((p) => (
              <li key={p.storeId}>
                <Link
                  href={`/admin/lojas/${p.storeId}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 hover:bg-muted/50"
                >
                  <span className="min-w-40 flex-1">
                    <span className="block font-medium">
                      {names.get(p.storeId) ?? "Loja"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {p.planName} · {formatBRL(p.priceCents)}/mês
                    </span>
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      ATTENTION_TONE[p.reason ?? "high"],
                    )}
                  >
                    {ATTENTION_LABEL[p.reason ?? "high"]}
                  </span>
                  <PlanUsageMeter plan={p} compact />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {attention.length > 15 && (
          <Link
            href="/admin/lojas?f=recusada"
            className="text-sm text-primary underline underline-offset-4"
          >
            Ver todas em Lojas
          </Link>
        )}
      </section>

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

type AttentionReason = "past_due" | "low" | "high";

const ATTENTION_ORDER: Record<AttentionReason, number> = {
  past_due: 0,
  low: 1,
  high: 2,
};
const ATTENTION_LABEL: Record<AttentionReason, string> = {
  past_due: "Cobrança recusada",
  low: "Pouco uso",
  high: "Perto do limite",
};
const ATTENTION_TONE: Record<AttentionReason, string> = {
  past_due: "bg-red-100 text-red-800",
  low: "bg-orange-100 text-orange-800",
  high: "bg-amber-100 text-amber-900",
};

function attentionReason(p: StorePlan): AttentionReason | null {
  if (p.status === "past_due") return "past_due";
  if (p.lowUsageAlert) return "low";
  if (p.status === "active" && p.usage.level === "high") return "high";
  return null;
}

function formatPercent(ratio: number): string {
  return ratio.toLocaleString("pt-BR", {
    style: "percent",
    maximumFractionDigits: 1,
  });
}
