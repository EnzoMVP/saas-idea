import {
  formatAge,
  formatBrl,
  isOrderTabKey,
  ORDER_TABS,
  type OrderTabKey,
} from "@capaki/domain";
import { getBalance } from "@capaki/orders";
import { cn } from "cn";
import { AlertTriangle, ChevronRight, Coins, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PushOptIn } from "@/components/push/push-opt-in";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { getTabCounts, listOrders } from "@/lib/orders/panel";
import { CoverThumb } from "./_components/cover-thumb";
import { MarkOrdersSeen } from "./_components/mark-orders-seen";
import { StatusBadge } from "./_components/status-badge";

export const metadata: Metadata = { title: "Pedidos" };

const EMPTY: Record<OrderTabKey, string> = {
  novos: "Nenhum pedido novo por enquanto. Compartilhe o link da sua loja!",
  "em-espera": "Nenhum pedido em espera.",
  aprovados: "Nenhum pedido aprovado aguardando produção.",
  "em-producao": "Nada em produção agora.",
  entregues: "Os pedidos entregues aparecem aqui.",
  encerrados: "Pedidos recusados, cancelados e expirados aparecem aqui.",
};

export default async function OrdersPage(props: PageProps<"/painel/pedidos">) {
  const { store } = await requireSeller();
  const { aba } = await props.searchParams;
  const tab: OrderTabKey = isOrderTabKey(aba) ? aba : "novos";
  // Antes das consultas: o que chegar enquanto a tela monta continua "novo".
  const renderedAt = new Date().toISOString();
  const [counts, rows, balance] = await Promise.all([
    getTabCounts(store.id),
    listOrders(store.id, tab),
    getBalance(store.id),
  ]);
  const now = new Date();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <MarkOrdersSeen renderedAt={renderedAt} />
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pedidos</h1>
        <Link
          href="/painel/creditos"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
            balance.available <= 5
              ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
              : "bg-card",
          )}
        >
          <Coins className="size-4" aria-hidden />
          <span>
            <strong className="font-semibold">{balance.available}</strong>{" "}
            {balance.available === 1 ? "crédito" : "créditos"}
          </span>
        </Link>
      </header>

      <PushOptIn />

      <nav
        aria-label="Filtrar pedidos"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        {ORDER_TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link
              key={t.key}
              href={
                t.key === "novos"
                  ? "/painel/pedidos"
                  : `/painel/pedidos?aba=${t.key}`
              }
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                active
                  ? "border-foreground bg-foreground text-background"
                  : "bg-card text-foreground hover:bg-muted",
              )}
            >
              {t.label}
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums",
                  active
                    ? "bg-background/20"
                    : "bg-muted text-muted-foreground",
                  t.key === "em-espera" &&
                    counts[t.key] > 0 &&
                    !active &&
                    "bg-amber-100 text-amber-900",
                )}
              >
                {counts[t.key]}
              </span>
            </Link>
          );
        })}
      </nav>

      {tab === "em-espera" && counts["em-espera"] > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="flex-1 text-sm">
            Estes pedidos chegaram sem créditos disponíveis. Suba de plano (a
            diferença de créditos entra na hora) e eles entram na fila de
            aprovação na ordem em que chegaram.
          </p>
          <Link
            href="/painel/creditos#plano"
            className={buttonVariants({ size: "lg" })}
          >
            Subir de plano
          </Link>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center text-muted-foreground">
          <Inbox className="size-8" aria-hidden />
          <p className="max-w-xs text-sm">{EMPTY[tab]}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5" data-testid="order-list">
          {rows.map((o) => (
            <li key={o.id}>
              <Link
                href={`/painel/pedidos/${o.id}`}
                className="flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50 active:bg-muted"
              >
                <div className="flex -space-x-6">
                  {(o.thumbs.length ? o.thumbs : [{ id: "x", url: null }]).map(
                    (t, i) => (
                      <CoverThumb
                        key={t.id}
                        url={t.url}
                        alt={`Capa do item ${i + 1}`}
                        className={cn(
                          "w-14 shadow-sm",
                          i > 0 && "ring-2 ring-card",
                        )}
                      />
                    ),
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">
                      #{o.number}
                    </span>
                    <span className="truncate">
                      {o.customerName ?? "Cliente"}
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {o.itemCount === 1 ? "1 item" : `${o.itemCount} itens`}
                    {o.quantity !== o.itemCount && ` · ${o.quantity} un.`} ·{" "}
                    {formatAge(o.submittedAt, now)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {tab === "encerrados" && <StatusBadge status={o.status} />}
                    {o.hasLowResWarning && (
                      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-amber-100 px-2 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        <AlertTriangle className="size-3.5" aria-hidden />
                        Baixa resolução
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-semibold tabular-nums">
                    {formatBrl(o.totalCents)}
                  </span>
                  <ChevronRight
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
