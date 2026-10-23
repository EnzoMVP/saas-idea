"use client";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cartTotals } from "@/lib/storefront/cart";
import { useCart } from "@/lib/storefront/cart-store";
import { formatBRL, pluralize } from "@/lib/storefront/format";
import { cn } from "@/lib/utils";
import { useStore } from "./store-context";

/** Ícone do carrinho no topo, com contador. */
export function CartButton({ className }: { className?: string }) {
  const store = useStore();
  const { cart } = useCart(store.id);
  const count = cart ? cartTotals(cart.entries).items : 0;
  return (
    <Link
      href={`/${store.slug}/carrinho`}
      aria-label={
        count ? `Carrinho, ${pluralize(count, "item", "itens")}` : "Carrinho"
      }
      className={cn(
        "relative inline-flex size-11 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm ring-1 ring-foreground/5 backdrop-blur transition active:scale-95",
        className,
      )}
    >
      <ShoppingBag className="size-5" />
      {count > 0 && (
        <span
          data-testid="cart-count"
          className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

/** Barra fixa no rodapé (estilo app de delivery) quando há itens no carrinho. */
export function CartBar() {
  const store = useStore();
  const pathname = usePathname();
  const { cart } = useCart(store.id);
  const hidden =
    pathname.endsWith("/carrinho") || pathname.endsWith("/personalizar");
  if (!cart || hidden) return null;
  const t = cartTotals(cart.entries);
  if (t.items === 0) return null;
  return (
    <>
      <div className="h-24" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Link
          href={`/${store.slug}/carrinho`}
          className="mx-auto flex h-14 max-w-md items-center justify-between gap-3 rounded-2xl bg-primary px-5 text-primary-foreground shadow-xl shadow-primary/25 transition active:scale-[0.99] animate-in slide-in-from-bottom-4 fade-in"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <ShoppingBag className="size-5" />
            {pluralize(t.items, "item", "itens")}
          </span>
          <span className="font-semibold">Ver carrinho</span>
          <span className="text-sm font-semibold tabular-nums">
            {formatBRL(t.totalCents)}
          </span>
        </Link>
      </div>
    </>
  );
}
