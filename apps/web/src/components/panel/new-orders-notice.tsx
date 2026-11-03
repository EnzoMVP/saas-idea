// Aviso do Início: pedidos que chegaram desde a última vez que a vendedora viu a lista (§6.9).
import { BellRingIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatOrderMoment, newOrdersHeadline } from "@/lib/panel/new-orders";
import type { NewOrders } from "@/lib/panel/new-orders-server";
import { DismissNewOrders } from "./dismiss-new-orders";

export function NewOrdersNotice({
  newOrders,
  renderedAt,
}: {
  newOrders: NewOrders;
  /** Momento em que o Início foi montado: dispensar marca como vistos só os pedidos até ali. */
  renderedAt: Date;
}) {
  const { count, recent } = newOrders;
  if (count === 0) return null;
  const more = count - recent.length;
  return (
    <section
      aria-labelledby="new-orders-title"
      className="rounded-3xl bg-card p-4 shadow-sm ring-2 ring-primary/35 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <BellRingIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="new-orders-title" className="font-semibold leading-snug">
            {newOrdersHeadline(count)}
          </h2>
          <p className="text-sm text-muted-foreground">
            Toque para ver e aprovar.
          </p>
        </div>
      </div>

      <ul className="mt-3 grid divide-y rounded-2xl bg-muted/50">
        {recent.map((o) => (
          <li key={o.id}>
            <Link
              href={`/painel/pedidos/${o.id}`}
              className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm transition hover:bg-muted"
            >
              <span className="shrink-0 font-semibold tabular-nums">
                #{o.number}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {o.customerName ?? "Cliente"}
                {o.status === "awaiting_credits" ? (
                  <span className="text-amber-700"> · sem crédito</span>
                ) : null}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {formatOrderMoment(o.submittedAt, renderedAt)}
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 ? (
        <p className="mt-2 px-1 text-sm text-muted-foreground">
          e mais {more} {more === 1 ? "pedido" : "pedidos"}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/painel/pedidos"
          className={buttonVariants({
            className:
              "h-11 flex-1 rounded-xl text-base font-semibold sm:flex-none sm:px-6",
          })}
        >
          Ver todos os pedidos
        </Link>
        <DismissNewOrders renderedAt={renderedAt.toISOString()} />
      </div>
    </section>
  );
}
