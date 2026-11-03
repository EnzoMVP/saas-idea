"use client";
// Lista "Meus pedidos" da loja (spec §4.7): pedidos guardados neste aparelho, com status do servidor.
import {
  ChevronRight,
  CircleAlert,
  PackageSearch,
  ReceiptText,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import type { CustomerOrderSummary } from "@/lib/orders/customer-orders";
import { formatBRL, formatDateTime, pluralize } from "@/lib/storefront/format";
import {
  type SavedOrder,
  type SavedOrderTone,
  toneForStatus,
} from "@/lib/storefront/my-orders";
import {
  rememberOrder,
  useSavedOrders,
} from "@/lib/storefront/my-orders-store";
import { cn } from "@/lib/utils";
import { waMeLink } from "@/lib/whatsapp";
import { SaveOrderLink } from "./save-order-link";
import { useStore } from "./store-context";
import { WhatsappIcon } from "./whatsapp-button";

type LookupFn = (
  slug: string,
  tokens: string[],
) => Promise<{ ok: true; orders: CustomerOrderSummary[] } | { ok: false }>;

type Remote =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; byToken: Map<string, CustomerOrderSummary> };

const TONE_CHIP: Record<SavedOrderTone, string> = {
  active: "bg-sky-500/10 text-sky-800",
  done: "bg-emerald-500/10 text-emerald-700",
  ended: "bg-destructive/10 text-destructive",
  missing: "bg-muted text-muted-foreground",
};

export function MyOrdersView({ lookup }: { lookup: LookupFn }) {
  const store = useStore();
  const { orders, forget } = useSavedOrders(store.id);
  const [remote, setRemote] = useState<Remote>({ state: "loading" });
  // Independe da ordem: atualizar data/número locais não dispara outra busca.
  const tokenKey =
    orders
      ?.map((o) => o.token)
      .sort()
      .join(",") ?? null;

  const refresh = useCallback(async () => {
    if (!tokenKey) return;
    setRemote({ state: "loading" });
    const r = await lookup(store.slug, tokenKey.split(",")).catch(() => null);
    if (!r?.ok) {
      setRemote({ state: "error" });
      return;
    }
    setRemote({
      state: "ready",
      byToken: new Map(r.orders.map((o) => [o.token, o])),
    });
    // Mantém número/data/total locais em dia com o servidor (o registro local é só para exibir).
    for (const o of r.orders)
      rememberOrder(store.id, {
        token: o.token,
        number: o.number,
        submittedAt: o.submittedAt,
        totalCents: o.totalCents,
      });
  }, [lookup, store.id, store.slug, tokenKey]);

  // Busca de novo só quando a lista de tokens muda (não quando o registro local é atualizado).
  // biome-ignore lint/correctness/useExhaustiveDependencies: tokenKey é a dependência real
  useEffect(() => {
    void refresh();
  }, [tokenKey]);

  const contact = useMemo(
    () =>
      waMeLink(
        store.whatsapp,
        "Olá! Fiz um pedido na sua loja e perdi o link de acompanhamento. Pode me enviar?",
      ),
    [store.whatsapp],
  );

  if (orders === null) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-3 px-4 pt-6">
        <div className="h-7 w-40 animate-pulse rounded-lg bg-muted" />
        <div className="h-36 animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div
        className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-6 pt-16 text-center"
        data-testid="my-orders-empty"
      >
        <div className="flex size-16 items-center justify-center rounded-2xl bg-muted">
          <ReceiptText className="size-7 text-muted-foreground" />
        </div>
        <h1 className="mt-5 text-xl font-semibold">
          Nenhum pedido neste aparelho
        </h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
          Os pedidos que você enviar por aqui aparecem nesta lista. Se você
          pediu em outro celular ou navegador, abra o link do pedido uma vez
          aqui e ele passa a aparecer.
        </p>
        <Link
          href={`/${store.slug}`}
          className={cn(
            buttonVariants(),
            "mt-6 h-12 rounded-xl px-6 text-base",
          )}
        >
          Ver produtos
        </Link>
        <LostLinkHint href={contact} className="mt-8" />
      </div>
    );
  }

  function remove(o: SavedOrder, tone: SavedOrderTone) {
    if (
      (tone === "active" || tone === "done") &&
      !window.confirm(
        `Tirar o pedido #${o.number} desta lista? O pedido continua com a loja; só o atalho sai deste aparelho.`,
      )
    )
      return;
    forget(o.token);
    toast("Pedido removido da lista", {
      action: {
        label: "Desfazer",
        onClick: () =>
          rememberOrder(store.id, {
            token: o.token,
            number: o.number,
            submittedAt: o.submittedAt,
            totalCents: o.totalCents,
          }),
      },
    });
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-6 pb-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Meus pedidos</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {pluralize(orders.length, "pedido", "pedidos")} salvos neste
            aparelho
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={remote.state === "loading"}
          aria-label="Atualizar status"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background ring-1 ring-foreground/10 transition hover:bg-muted active:scale-95 disabled:opacity-60"
        >
          <RefreshCw
            className={cn(
              "size-5",
              remote.state === "loading" && "animate-spin",
            )}
          />
        </button>
      </div>

      {remote.state === "error" && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl bg-destructive/5 p-4 text-sm"
        >
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" />
          <span>
            Não deu para atualizar os status agora. Confira sua internet e toque
            em atualizar.
          </span>
        </div>
      )}

      <ul className="space-y-3" data-testid="my-orders-list">
        {orders.map((o) => (
          <OrderCard
            key={o.token}
            saved={o}
            remote={remote}
            storeName={store.name}
            onRemove={remove}
          />
        ))}
      </ul>

      <LostLinkHint href={contact} />
    </div>
  );
}

function OrderCard({
  saved,
  remote,
  storeName,
  onRemove,
}: {
  saved: SavedOrder;
  remote: Remote;
  storeName: string;
  onRemove: (o: SavedOrder, tone: SavedOrderTone) => void;
}) {
  const info =
    remote.state === "ready" ? (remote.byToken.get(saved.token) ?? null) : null;
  const known = remote.state === "ready";
  const tone: SavedOrderTone | null = known
    ? toneForStatus(info?.status ?? null)
    : null;
  const href = `/pedido/${saved.token}`;
  const label =
    remote.state === "loading"
      ? "Atualizando…"
      : remote.state === "error"
        ? "Status indisponível"
        : (info?.statusLabel ?? "Não encontrado");

  return (
    <li
      className="rounded-3xl bg-background p-4 ring-1 ring-foreground/5"
      data-testid="my-order"
      data-tone={tone ?? "unknown"}
    >
      <div className="flex gap-3.5">
        <div className="relative flex w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted shadow-sm [aspect-ratio:3/4]">
          {info?.thumbUrl ? (
            <Image
              src={info.thumbUrl}
              alt=""
              fill
              unoptimized
              sizes="56px"
              className="object-cover"
            />
          ) : (
            <PackageSearch className="size-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">
            Pedido #{info?.number ?? saved.number} ·{" "}
            {formatDateTime(info?.submittedAt ?? saved.submittedAt)}
          </p>
          <span
            className={cn(
              "mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-semibold",
              tone ? TONE_CHIP[tone] : "bg-muted text-muted-foreground",
            )}
            data-testid="my-order-status"
          >
            {label}
          </span>
          {info && info.items.length > 0 && (
            <p className="mt-1.5 line-clamp-2 text-sm">
              {info.items
                .map(
                  (i) =>
                    `${i.productName} (${i.sizeLabel})${i.quantity > 1 ? ` × ${i.quantity}` : ""}`,
                )
                .join(" · ")}
            </p>
          )}
          <p className="mt-1 text-sm font-semibold tabular-nums">
            {formatBRL(info?.totalCents ?? saved.totalCents)}
          </p>
        </div>
      </div>

      {tone === "missing" ? (
        <div className="mt-3 rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">
          Não encontramos este pedido. A loja pode ter apagado os dados ou o
          link não é desta loja.
        </div>
      ) : tone === "ended" && info ? (
        <p className="mt-3 text-sm text-muted-foreground">{info.statusHint}</p>
      ) : null}

      <div className="mt-3 space-y-2">
        {tone !== "missing" && (
          <Link
            href={href}
            className="flex h-11 items-center justify-between rounded-full bg-foreground/[0.04] px-4 text-sm font-semibold transition hover:bg-muted active:scale-[0.99]"
          >
            Acompanhar pedido
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        )}
        {(tone === "active" || tone === "done" || tone === null) && (
          <SaveOrderLink
            size="sm"
            token={saved.token}
            orderNumber={saved.number}
            storeName={storeName}
          />
        )}
        <button
          type="button"
          onClick={() => onRemove(saved, tone ?? "active")}
          className={cn(
            "inline-flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13px] font-medium transition active:scale-[0.98]",
            tone === "missing" || tone === "ended"
              ? "bg-background text-foreground ring-1 ring-foreground/10 hover:bg-muted"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          <Trash2 className="size-4" />
          Remover da lista
        </button>
      </div>
    </li>
  );
}

function LostLinkHint({
  href,
  className,
}: {
  href: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-accent/50 p-4 text-left text-sm leading-relaxed",
        className,
      )}
    >
      <p className="font-semibold">Não achou um pedido?</p>
      <p className="mt-1 text-muted-foreground">
        Esta lista fica só neste aparelho. Peça o link de acompanhamento à loja
        pelo WhatsApp; ao abrir o link aqui, o pedido volta para a lista.
      </p>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-background px-4 font-medium ring-1 ring-foreground/10 transition hover:bg-muted active:scale-[0.98]"
      >
        <WhatsappIcon className="size-4 text-[#25d366]" />
        Pedir o link à loja
      </a>
    </div>
  );
}
