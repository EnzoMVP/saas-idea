import type { Metadata } from "next";
import { CartBar } from "@/components/storefront/cart-button";
import { DemoBanner } from "@/components/storefront/demo-banner";
import { InAppBrowserPrompt } from "@/components/storefront/inapp-browser-prompt";
import { StoreProvider } from "@/components/storefront/store-context";
import { resolveStore, toPublicStore } from "@/lib/storefront/store";

export async function generateMetadata({
  params,
}: LayoutProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const r = await resolveStore(slug);
  if (r.kind === "not_found" || r.kind === "redirect") return {};
  if (r.kind === "suspended") return { title: { absolute: r.store.name } };
  const store = await toPublicStore(r.store);
  const description = `Monte e personalize seu pedido na ${store.name}.`;
  return {
    title: { absolute: store.name },
    description,
    openGraph: {
      title: store.name,
      description,
      type: "website",
      locale: "pt_BR",
      images: store.bannerUrl ? [{ url: store.bannerUrl }] : undefined,
    },
  };
}

export default async function StoreLayout({
  children,
  params,
}: LayoutProps<"/[slug]">) {
  const { slug } = await params;
  const r = await resolveStore(slug);
  // not_found/redirect/suspended são tratados por cada página (que conhece o caminho completo).
  if (r.kind !== "active") return children;
  const store = await toPublicStore(r.store);
  return (
    <StoreProvider store={store}>
      <div className="flex min-h-dvh flex-col bg-[oklch(0.985_0.004_40)]">
        {store.demo ? <DemoBanner /> : null}
        {children}
        <CartBar />
      </div>
      <InAppBrowserPrompt />
    </StoreProvider>
  );
}
