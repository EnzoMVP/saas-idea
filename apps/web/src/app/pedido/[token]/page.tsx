import { Check, CircleSlash, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelOrderButton } from "@/components/storefront/cancel-order-button";
import { CoverThumb } from "@/components/storefront/cover-thumb";
import { InAppBrowserPrompt } from "@/components/storefront/inapp-browser-prompt";
import { RememberOrder } from "@/components/storefront/remember-order";
import { SaveOrderLink } from "@/components/storefront/save-order-link";
import { StoreAvatar } from "@/components/storefront/store-avatar";
import { StoreFooter } from "@/components/storefront/store-footer";
import { WhatsappButton } from "@/components/storefront/whatsapp-button";
import { APP_URL } from "@/lib/brand";
import { formatBRL, formatDateTime } from "@/lib/storefront/format";
import { loadTracking } from "@/lib/storefront/tracking";
import { cn } from "@/lib/utils";
import { buildStoreContactMessage, waMeLink } from "@/lib/whatsapp";
import { cancelAndReopenAction } from "./actions";

export const metadata: Metadata = {
  title: "Acompanhar pedido",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function TrackingPage({
  params,
}: PageProps<"/pedido/[token]">) {
  const { token } = await params;
  const v = await loadTracking(token);
  if (!v) notFound();
  const trackingUrl = `${APP_URL}/pedido/${v.token}`;
  const contact = waMeLink(
    v.store.whatsapp,
    buildStoreContactMessage({
      storeName: v.store.name,
      orderNumber: v.orderNumber,
      trackingUrl,
    }),
  );
  const negative = v.ended;

  return (
    <div className="flex min-h-dvh flex-col bg-[oklch(0.985_0.004_40)]">
      <header className="border-b border-foreground/5 bg-background">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2.5 px-4">
          <Link
            href={`/${v.store.slug}`}
            className="flex min-w-0 items-center gap-2.5"
          >
            <StoreAvatar
              name={v.store.name}
              url={v.store.avatarUrl}
              size={32}
            />
            <span className="truncate text-[15px] font-semibold">
              {v.store.name}
            </span>
          </Link>
          <Link
            href={`/${v.store.slug}/pedidos`}
            className="ml-auto inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ring-foreground/10 transition hover:bg-muted active:scale-95"
          >
            <ReceiptText className="size-4" />
            Meus pedidos
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 pt-6">
        <section className="rounded-3xl bg-background p-5 ring-1 ring-foreground/5">
          <p className="text-sm text-muted-foreground">
            Pedido #{v.orderNumber} · {formatDateTime(v.submittedAt)}
          </p>
          <h1
            className={cn(
              "mt-1 text-2xl font-bold tracking-tight",
              negative && "text-destructive",
            )}
            data-testid="order-status"
          >
            {v.statusLabel}
          </h1>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
            {v.statusHint}
          </p>

          {negative ? (
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-destructive/5 p-4 text-sm">
              <CircleSlash className="size-5 shrink-0 text-destructive" />
              Este pedido não segue mais. Se quiser, faça um novo pedido na
              loja.
            </div>
          ) : (
            <ol className="mt-6 space-y-0" aria-label="Andamento do pedido">
              {v.timeline.map((s, i) => (
                <li
                  key={s.key}
                  data-state={s.state}
                  aria-current={s.state === "current" ? "step" : undefined}
                  className="relative flex gap-3.5 pb-5 last:pb-0"
                >
                  {i < v.timeline.length - 1 && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute top-7 left-[13px] h-[calc(100%-1.5rem)] w-0.5",
                        s.state === "done"
                          ? "bg-emerald-500"
                          : "bg-foreground/10",
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full",
                      s.state === "done" && "bg-emerald-500 text-white",
                      s.state === "current" &&
                        "bg-primary text-primary-foreground ring-4 ring-primary/15",
                      s.state === "upcoming" &&
                        "bg-muted text-muted-foreground",
                    )}
                  >
                    {s.state === "done" ? (
                      <Check className="size-4" strokeWidth={3} />
                    ) : (
                      <span className="size-2 rounded-full bg-current" />
                    )}
                  </span>
                  <div className="pt-0.5">
                    <p
                      className={cn(
                        "text-[15px]",
                        s.state === "upcoming"
                          ? "text-muted-foreground"
                          : "font-semibold",
                      )}
                    >
                      {s.label}
                    </p>
                    {s.at && (
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(s.at)}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="space-y-2.5">
          <WhatsappButton href={contact} className="w-full">
            Falar com a vendedora
          </WhatsappButton>
          {v.canCancel && (
            <CancelOrderButton
              cancel={cancelAndReopenAction.bind(null, v.token)}
            />
          )}
          {v.canCancel && (
            <p className="px-2 text-center text-xs text-muted-foreground">
              Errou algo? Enquanto a vendedora não aprova, você pode cancelar e
              corrigir.
            </p>
          )}
        </section>

        <section className="rounded-3xl bg-background p-5 ring-1 ring-foreground/5">
          <h2 className="text-[15px] font-semibold">Itens</h2>
          <ul className="mt-1 divide-y divide-foreground/5">
            {v.items.map((it) => (
              <li key={it.id} className="flex gap-3.5 py-4">
                {it.thumbUrl ? (
                  <div
                    className="relative w-16 shrink-0 overflow-hidden rounded-md shadow-sm"
                    style={{ aspectRatio: "3 / 4" }}
                  >
                    <Image
                      src={it.thumbUrl}
                      alt=""
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <CoverThumb
                    spec={it.spec}
                    design={it.design}
                    images={it.images}
                    fonts={v.fonts}
                    width={64}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2">
                    <p className="truncate text-[15px] font-semibold">
                      {it.productName}
                    </p>
                    <p className="shrink-0 text-[15px] font-semibold tabular-nums">
                      {formatBRL(it.unitPriceCents * it.quantity)}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {it.sizeLabel} · {it.quantity}×{" "}
                    {formatBRL(it.unitPriceCents)}
                  </p>
                  {it.options.length > 0 && (
                    <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                      {it.options.map((o) => (
                        <div key={o.groupName} className="contents">
                          <dt className="text-muted-foreground">
                            {o.groupName}
                          </dt>
                          <dd>{o.optionName}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between border-t border-foreground/5 pt-4">
            <span className="text-muted-foreground">Total</span>
            <span className="text-xl font-bold tabular-nums">
              {formatBRL(v.totalCents)}
            </span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            O pagamento e a entrega são combinados diretamente com a vendedora.
          </p>
        </section>

        {!negative && (
          <section className="rounded-3xl bg-background p-5 ring-1 ring-foreground/5">
            <h2 className="text-[15px] font-semibold">
              Salve o link do pedido
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Este pedido fica em Meus pedidos neste aparelho. Para ver em outro
              celular ou navegador, guarde o link.
            </p>
            <SaveOrderLink
              className="mt-3"
              token={v.token}
              orderNumber={v.orderNumber}
              storeName={v.store.name}
            />
          </section>
        )}
      </main>
      <RememberOrder
        storeId={v.store.id}
        token={v.token}
        number={v.orderNumber}
        submittedAt={v.submittedAt}
        totalCents={v.totalCents}
      />
      <StoreFooter />
      <InAppBrowserPrompt />
    </div>
  );
}
