import { MessageCircle, SearchX } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CartButton } from "@/components/storefront/cart-button";
import { DesignGrid } from "@/components/storefront/design-grid";
import { MyOrdersButton } from "@/components/storefront/my-orders-button";
import { ProductCard } from "@/components/storefront/product-card";
import { StoreAvatar } from "@/components/storefront/store-avatar";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreSearch } from "@/components/storefront/store-search";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { WhatsappIcon } from "@/components/storefront/whatsapp-button";
import { listFontsForStore } from "@/lib/fonts/server";
import {
  getStoreProducts,
  searchStoreDesigns,
  searchStoreProducts,
} from "@/lib/storefront/catalog";
import { firstParam, loadStorePage, queryString } from "@/lib/storefront/page";
import { cleanSearchQuery } from "@/lib/storefront/search";
import { buildStoreContactMessage, waMeLink } from "@/lib/whatsapp";
import { loadMoreStoreSearch } from "./actions";

export default async function StoreHomePage({
  params,
  searchParams,
}: PageProps<"/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = await loadStorePage(slug, queryString(sp));
  if (page.kind === "suspended") return <StoreUnavailable name={page.name} />;
  const { store } = page;
  const [products, fonts] = await Promise.all([
    getStoreProducts(store.id),
    listFontsForStore(store.id),
  ]);
  const q = products.length > 0 ? cleanSearchQuery(firstParam(sp.q)) : null;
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
            {/* Loja de demonstração (§4.8): o WhatsApp dela não é de ninguém. */}
            {store.demo ? null : (
              <a
                href={contact}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-background px-4 text-sm font-medium ring-1 ring-foreground/10 transition hover:bg-muted active:scale-[0.98]"
              >
                <WhatsappIcon className="size-4 text-[#25d366]" />
                Falar com a loja
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6">
        {products.length > 0 && (
          <StoreSearch
            action={`/${store.slug}`}
            defaultValue={q}
            label="Buscar na loja"
            placeholder="Buscar na loja (ex.: agenda minimalista)"
            className="mb-7"
          />
        )}
        {q ? (
          <SearchResults storeId={store.id} slug={store.slug} q={q} />
        ) : (
          <>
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
                    fonts={fonts}
                    priority={i < 2}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <StoreFooter />
    </>
  );
}

/** Busca na loja inteira: produtos e modelos prontos de todos os produtos. */
async function SearchResults({
  storeId,
  slug,
  q,
}: {
  storeId: string;
  slug: string;
  q: string;
}) {
  const [products, designs, fonts] = await Promise.all([
    searchStoreProducts(storeId, q),
    searchStoreDesigns(storeId, slug, q, 0),
    listFontsForStore(storeId),
  ]);
  if (products.length === 0 && designs.cards.length === 0)
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed px-6 py-10 text-center">
        <SearchX className="size-8 text-muted-foreground" />
        <p className="mt-3 font-semibold">Nada encontrado para “{q}”</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Tente outra palavra, como o nome do produto ou um tema.
        </p>
        <Link
          href={`/${slug}`}
          className="mt-5 inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-semibold text-background transition active:scale-95"
        >
          Ver todos os produtos
        </Link>
      </div>
    );
  return (
    <div className="grid gap-8">
      <h2 className="text-lg font-semibold">Resultados para “{q}”</h2>
      {products.length > 0 && (
        <section className="-mt-4">
          <h3 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Produtos
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                href={`/${slug}/${p.id}`}
                fonts={fonts}
              />
            ))}
          </div>
        </section>
      )}
      {designs.cards.length > 0 && (
        <section className={products.length === 0 ? "-mt-4" : undefined}>
          <h3 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Modelos prontos
          </h3>
          <div className="mt-3">
            <DesignGrid
              key={q}
              initial={designs.cards}
              initialNextOffset={designs.nextOffset}
              aspect={3 / 4}
              hrefBase=""
              fonts={fonts}
              loadMore={loadMoreStoreSearch.bind(null, slug, q)}
            />
          </div>
        </section>
      )}
    </div>
  );
}
