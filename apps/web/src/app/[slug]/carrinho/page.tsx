import type { Metadata } from "next";
import { CartView } from "@/components/storefront/cart-view";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { loadStorePage } from "@/lib/storefront/page";
import { refreshCartAction, submitOrderAction } from "./actions";

export const metadata: Metadata = { robots: { index: false } };

export default async function CartPage({
  params,
}: PageProps<"/[slug]/carrinho">) {
  const { slug } = await params;
  const page = await loadStorePage(slug, "/carrinho");
  if (page.kind === "suspended") return <StoreUnavailable name={page.name} />;
  return (
    <>
      <StoreHeader
        store={page.store}
        backHref={`/${page.store.slug}`}
        showCart={false}
      />
      <main className="flex flex-1 flex-col">
        <CartView refreshCart={refreshCartAction} submit={submitOrderAction} />
      </main>
    </>
  );
}
