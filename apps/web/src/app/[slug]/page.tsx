import { MessageCircle } from "lucide-react";
import Image from "next/image";
import { CartButton } from "@/components/storefront/cart-button";
import { MyOrdersButton } from "@/components/storefront/my-orders-button";
import { ProductCard } from "@/components/storefront/product-card";
import { StoreAvatar } from "@/components/storefront/store-avatar";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { WhatsappIcon } from "@/components/storefront/whatsapp-button";
import { getStoreProducts } from "@/lib/storefront/catalog";
import { loadStorePage } from "@/lib/storefront/page";
import { buildStoreContactMessage, waMeLink } from "@/lib/whatsapp";

export default async function StoreHomePage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const page = await loadStorePage(slug);
  if (page.kind === "suspended") return <StoreUnavailable name={page.name} />;
  const { store } = page;
  const products = await getStoreProducts(store.id);
  const contact = waMeLink(
    store.whatsapp,
    buildStoreContactMessage({ storeName: store.name }),
  );

  return (
    <>
      <header className="relative">
        <div className="relative h-36 overflow-hidden bg-gradient-to-br from-primary/70 via-primary/40 to-accent sm:h-56 md:mx-auto md:mt-4 md:max-w-5xl md:rounded-3xl">
          {store.bannerUrl && (
            <Image
              src={store.bannerUrl}
              alt=""
              fill
              priority
              unoptimized
              sizes="(min-width: 1024px) 1024px, 100vw"
              className="object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
        </div>
        <div className="absolute top-3 right-3 flex items-center gap-2 md:top-7 md:right-[max(1.75rem,calc(50%-32rem+1rem))]">
          <MyOrdersButton labelled />
          <CartButton />
        </div>
        <div className="mx-auto max-w-5xl px-4">
          <div className="-mt-10 flex items-end gap-3 sm:-mt-12">
            <StoreAvatar
              name={store.name}
              url={store.avatarUrl}
              size={84}
              className="ring-4 ring-[oklch(0.985_0.004_40)] shadow-md"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl leading-tight font-bold tracking-tight">
                {store.name}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <MessageCircle className="size-4" />
                Você monta, a loja confirma pelo WhatsApp
              </p>
            </div>
            <a
              href={contact}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-background px-4 text-sm font-medium ring-1 ring-foreground/10 transition hover:bg-muted active:scale-[0.98]"
            >
              <WhatsappIcon className="size-4 text-[#25d366]" />
              Falar com a loja
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-7">
        <h2 className="text-lg font-semibold">Escolha seu produto</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Personalize a capa do seu jeito e veja como fica antes de pedir.
        </p>
        {products.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            Esta loja ainda não tem produtos disponíveis.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {products.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                href={`/${store.slug}/${p.id}`}
                priority={i < 2}
              />
            ))}
          </div>
        )}
      </main>
      <StoreFooter />
    </>
  );
}
