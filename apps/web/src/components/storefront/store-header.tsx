import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { PublicStore } from "@/lib/storefront/types";
import { CartButton } from "./cart-button";
import { MyOrdersButton } from "./my-orders-button";
import { StoreAvatar } from "./store-avatar";

/** Barra superior das páginas internas da loja. */
export function StoreHeader({
  store,
  backHref,
  backLabel = "Voltar",
  showCart = true,
  showOrders = true,
}: {
  store: PublicStore;
  backHref?: string;
  backLabel?: string;
  showCart?: boolean;
  showOrders?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-foreground/5 bg-background/85 backdrop-blur-md supports-backdrop-filter:bg-background/70">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3">
        {backHref && (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="-ml-1 inline-flex size-10 items-center justify-center rounded-full transition hover:bg-muted active:scale-95"
          >
            <ChevronLeft className="size-5" />
          </Link>
        )}
        <Link
          href={`/${store.slug}`}
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <StoreAvatar name={store.name} url={store.avatarUrl} size={32} />
          <span className="truncate text-[15px] font-semibold">
            {store.name}
          </span>
        </Link>
        {showOrders && <MyOrdersButton className="shadow-none ring-0" />}
        {showCart && <CartButton className="shadow-none ring-0" />}
      </div>
    </header>
  );
}
