"use client";
import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { useSavedOrders } from "@/lib/storefront/my-orders-store";
import { cn } from "@/lib/utils";
import { useStore } from "./store-context";

/** Atalho "Meus pedidos" ao lado do carrinho. `labelled` mostra o texto (topo da página da loja). */
export function MyOrdersButton({
  labelled = false,
  className,
}: {
  labelled?: boolean;
  className?: string;
}) {
  const store = useStore();
  const { orders } = useSavedOrders(store.id);
  const count = orders?.length ?? 0;
  return (
    <Link
      href={`/${store.slug}/pedidos`}
      aria-label={
        count
          ? `Meus pedidos, ${count} ${count === 1 ? "pedido" : "pedidos"} neste aparelho`
          : "Meus pedidos"
      }
      data-testid="my-orders-link"
      className={cn(
        "relative inline-flex h-11 items-center justify-center gap-2 rounded-full bg-background/90 text-foreground shadow-sm ring-1 ring-foreground/5 backdrop-blur transition active:scale-95",
        labelled ? "px-4 text-sm font-medium" : "w-11",
        className,
      )}
    >
      <ReceiptText className="size-5 shrink-0" />
      {labelled && <span>Meus pedidos</span>}
      {count > 0 && !labelled && (
        <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-[11px] font-bold text-background">
          {count}
        </span>
      )}
    </Link>
  );
}
