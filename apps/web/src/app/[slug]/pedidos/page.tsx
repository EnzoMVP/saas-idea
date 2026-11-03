import type { Metadata } from "next";
import { MyOrdersView } from "@/components/storefront/my-orders-view";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { loadStorePage } from "@/lib/storefront/page";
import { lookupMyOrdersAction } from "./actions";

export const metadata: Metadata = {
  title: "Meus pedidos",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function MyOrdersPage({
  params,
}: PageProps<"/[slug]/pedidos">) {
  const { slug } = await params;
  const page = await loadStorePage(slug, "/pedidos");
  if (page.kind === "suspended") return <StoreUnavailable name={page.name} />;
  return (
    <>
      <StoreHeader
        store={page.store}
        backHref={`/${page.store.slug}`}
        showOrders={false}
      />
      <main className="flex flex-1 flex-col">
        <MyOrdersView lookup={lookupMyOrdersAction} />
      </main>
      <StoreFooter />
    </>
  );
}
