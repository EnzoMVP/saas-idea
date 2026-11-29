import { formatBrl } from "@capaki/domain";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdjustCreditsForm,
  StoreStatusForm,
} from "@/components/admin/admin-forms";
import { PlanSummary, PlanUsageMeter } from "@/components/admin/plan";
import {
  EmptyState,
  PageHeader,
  PaymentStatusBadge,
  SectionCard,
  StatCard,
  StoreStatusBadge,
} from "@/components/admin/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatBRL,
  formatDateTime,
  formatDelta,
  formatInt,
} from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { ADMIN_ACTION_LABELS, CREDIT_KIND_LABELS } from "@/lib/admin/labels";
import { getStoreDetail } from "@/lib/admin/queries";
import { listStorePlans } from "@/lib/admin/subscriptions";
import { cn } from "@/lib/utils";
import { adjustCreditsAction, setStoreStatusAction } from "./actions";

export const metadata: Metadata = { title: "Loja" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function actorLabel(actor: string, ownerUserId: string): string {
  if (actor === "system") return "Sistema";
  if (actor === ownerUserId) return "Vendedora";
  return "Admin";
}

export default async function AdminStorePage({
  params,
}: PageProps<"/admin/lojas/[id]">) {
  await assertAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [store, plans] = await Promise.all([
    getStoreDetail(id),
    listStorePlans(),
  ]);
  if (!store) notFound();
  const plan = plans.get(store.id);

  return (
    <>
      <Link
        href="/admin/lojas"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Lojas
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {store.name}
            <StoreStatusBadge status={store.status} closedAt={store.closedAt} />
          </span>
        }
        description={
          <span className="flex flex-col gap-0.5">
            <a
              href={`/${store.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-1 hover:text-foreground"
            >
              /{store.slug}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <span>
              {store.ownerEmail ?? "e-mail indisponível"} · WhatsApp +
              {store.whatsapp} · desde {formatDateTime(store.createdAt)}
            </span>
          </span>
        }
      />

      {store.status === "suspended" && store.suspendedReason ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          Suspensa: {store.suspendedReason}
        </p>
      ) : null}

      <section
        aria-label="Resumo"
        className="grid grid-cols-2 gap-3 lg:grid-cols-5"
      >
        <StatCard
          tone="primary"
          label="Disponível"
          value={
            <span data-testid="store-available">
              {formatInt(store.available)}
            </span>
          }
        />
        <StatCard label="Saldo total" value={formatInt(store.balance)} />
        <StatCard label="Reservado" value={formatInt(store.reserved)} />
        <StatCard
          label="Pedidos no mês"
          value={
            <span data-testid="store-orders-month">
              {formatInt(store.ordersThisMonth)}
            </span>
          }
          hint={`${formatInt(store.productsThisMonth)} produto(s) aprovado(s)`}
        />
        <StatCard
          label="Última atividade"
          value={
            <span className="text-base">
              {formatDateTime(store.lastActivityAt)}
            </span>
          }
        />
      </section>

      <SectionCard title="Plano">
        {plan ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">Plano</dt>
              <dd className="mt-1">
                <PlanSummary plan={plan} />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Mensalidade</dt>
              <dd className="mt-1 font-medium tabular-nums">
                {formatBrl(plan.priceCents)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {plan.status === "cancelled"
                  ? "Cancelada em"
                  : "Próxima cobrança"}
              </dt>
              <dd className="mt-1">
                {formatDateTime(
                  plan.status === "cancelled"
                    ? plan.cancelledAt
                    : plan.nextChargeAt,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Uso do plano (30 dias)</dt>
              <dd className="mt-1">
                <PlanUsageMeter plan={plan} />
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Sem assinatura.</p>
        )}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          id="ajuste"
          title="Ajuste manual de créditos"
          description="Mexe só no saldo total. Todo ajuste vai para o extrato com o motivo."
        >
          <AdjustCreditsForm
            action={adjustCreditsAction.bind(null, store.id)}
            available={store.available}
          />
        </SectionCard>
        <SectionCard
          id="status"
          title={store.status === "active" ? "Suspender loja" : "Reativar loja"}
        >
          <StoreStatusForm
            action={setStoreStatusAction.bind(null, store.id)}
            currentStatus={store.status}
          />
        </SectionCard>
      </div>

      <SectionCard
        id="extrato"
        title="Extrato de créditos"
        description="Últimas 200 movimentações, mais recentes primeiro."
      >
        {store.ledger.length === 0 ? (
          <EmptyState>Nenhuma movimentação ainda.</EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead className="text-right">Reservado</TableHead>
                <TableHead className="text-right">Saldo após</TableHead>
                <TableHead>Motivo / referência</TableHead>
                <TableHead>Por</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {store.ledger.map((e) => (
                <TableRow key={e.id} data-kind={e.kind}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(e.createdAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {CREDIT_KIND_LABELS[e.kind] ?? e.kind}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      e.balanceDelta > 0 && "text-emerald-700",
                      e.balanceDelta < 0 && "text-destructive",
                    )}
                  >
                    {e.balanceDelta === 0 ? "—" : formatDelta(e.balanceDelta)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {e.reservedDelta === 0 ? "—" : formatDelta(e.reservedDelta)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {e.balanceAfter}
                    <span className="text-muted-foreground">
                      {" "}
                      ({e.reservedAfter} res.)
                    </span>
                  </TableCell>
                  <TableCell className="max-w-72 whitespace-normal">
                    {e.reason ??
                      (e.paymentId
                        ? "Pagamento Mercado Pago"
                        : e.orderId
                          ? `Pedido ${e.orderId.slice(0, 8)}`
                          : "—")}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {actorLabel(e.actor, store.ownerUserId)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      <SectionCard id="pagamentos" title="Pagamentos (Mercado Pago)">
        {store.payments.length === 0 ? (
          <EmptyState>Nenhuma compra de créditos.</EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Pacote</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>ID Mercado Pago</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {store.payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(p.createdAt)}
                  </TableCell>
                  <TableCell>{formatInt(p.credits)} créditos</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBRL(p.amountCents)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={p.status} />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {p.providerPaymentId ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      <SectionCard id="historico" title="Histórico administrativo">
        {store.audit.length === 0 ? (
          <EmptyState>Nenhuma suspensão ou reativação.</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {store.audit.map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 py-2">
                <span className="font-medium">
                  {ADMIN_ACTION_LABELS[a.action]} ·{" "}
                  <span className="font-normal text-muted-foreground">
                    {formatDateTime(a.createdAt)}
                  </span>
                </span>
                <span className="text-muted-foreground">{a.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
