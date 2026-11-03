"use client";
import { CheckCircle2, ChevronRight, PackageSearch } from "lucide-react";
import Link from "next/link";
import type { SentOrder } from "@/lib/storefront/cart-store";
import { formatBRL } from "@/lib/storefront/format";
import { SaveOrderLink } from "./save-order-link";
import { useStore } from "./store-context";
import { WhatsappButton } from "./whatsapp-button";

/** Tela de sucesso depois de enviar o pedido. */
export function OrderSuccess({
  order,
  onDone,
}: {
  order: SentOrder;
  onDone: () => void;
}) {
  const store = useStore();
  return (
    <div
      className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-5 pt-10 text-center"
      data-testid="order-success"
    >
      <div className="relative">
        <div className="absolute inset-0 animate-ping rounded-full bg-emerald-400/30 [animation-iteration-count:2]" />
        <CheckCircle2
          className="relative size-20 text-emerald-500"
          strokeWidth={1.75}
        />
      </div>
      <h1 className="mt-6 text-2xl font-bold tracking-tight">
        Pedido #{order.orderNumber} enviado
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
        Agora é só combinar o pagamento e a entrega com {store.name}. Mande uma
        mensagem — o resumo do pedido já vai pronto.
      </p>
      <p className="mt-3 text-sm">
        Total:{" "}
        <span className="font-semibold">{formatBRL(order.totalCents)}</span>
      </p>

      <WhatsappButton href={order.sellerWhatsappLink} className="mt-7 w-full">
        Falar com a vendedora no WhatsApp
      </WhatsappButton>

      <Link
        href={`/pedido/${order.trackingToken}`}
        className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-background p-4 text-left ring-1 ring-foreground/10 transition hover:bg-muted active:scale-[0.99]"
      >
        <PackageSearch className="size-6 text-primary" />
        <span className="flex-1">
          <span className="block text-[15px] font-semibold">
            Acompanhar pedido
          </span>
          <span className="block text-sm text-muted-foreground">
            Veja o andamento a qualquer momento
          </span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" />
      </Link>

      <section
        aria-labelledby="save-link-title"
        className="mt-3 w-full rounded-2xl bg-accent/50 p-4 text-left"
      >
        <h2 id="save-link-title" className="text-[15px] font-semibold">
          Salve o link do pedido
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Ele fica em{" "}
          <Link
            href={`/${store.slug}/pedidos`}
            onClick={onDone}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Meus pedidos
          </Link>{" "}
          neste aparelho. Para ver em outro celular ou navegador, copie o link
          ou mande para você no WhatsApp.
        </p>
        <SaveOrderLink
          className="mt-3"
          token={order.trackingToken}
          orderNumber={order.orderNumber}
          storeName={store.name}
        />
      </section>

      <Link
        href={`/${store.slug}`}
        onClick={onDone}
        className="mt-6 text-sm font-medium text-muted-foreground underline-offset-4 hover:underline"
      >
        Voltar para a loja
      </Link>
    </div>
  );
}
