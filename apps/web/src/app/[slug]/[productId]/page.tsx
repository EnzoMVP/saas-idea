import { ImagePlus, LayoutGrid, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignCard, DesignGrid } from "@/components/storefront/design-grid";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { getProductPage, isUuid, listDesigns } from "@/lib/storefront/catalog";
import { formatBRL } from "@/lib/storefront/format";
import { firstParam, loadStorePage, queryString } from "@/lib/storefront/page";
import { resolveStore } from "@/lib/storefront/store";
import { cn } from "@/lib/utils";
import { loadMoreDesigns } from "./actions";

export async function generateMetadata({
  params,
}: PageProps<"/[slug]/[productId]">): Promise<Metadata> {
  const { slug, productId } = await params;
  const r = await resolveStore(slug);
  if (r.kind !== "active") return {};
  const data = await getProductPage(r.store.id, productId);
  return data
    ? { title: { absolute: `${data.product.name} · ${r.store.name}` } }
    : {};
}

export default async function ProductPage({
  params,
  searchParams,
}: PageProps<"/[slug]/[productId]">) {
  const { slug, productId } = await params;
  const sp = await searchParams;
  const page = await loadStorePage(slug, `/${productId}${queryString(sp)}`);
  if (page.kind === "suspended") return <StoreUnavailable name={page.name} />;
  const { store } = page;
  const data = await getProductPage(store.id, productId);
  if (!data) notFound();

  const tema = firstParam(sp.tema);
  const themeId =
    isUuid(tema) && data.themes.some((t) => t.id === tema) ? tema : null;
  const first =
    data.totalDesigns > 0
      ? await listDesigns(store.id, productId, themeId, 0)
      : { cards: [], nextOffset: null };
  const base = `/${store.slug}/${productId}`;
  const customize = `${base}/personalizar`;
  const hasDesigns = data.totalDesigns > 0;

  return (
    <>
      <StoreHeader store={store} backHref={`/${store.slug}`} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5">
        <h1 className="text-2xl font-bold tracking-tight">
          {data.product.name}
        </h1>
        {data.product.description && (
          <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">
            {data.product.description}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {data.sizes.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 text-sm ring-1 ring-foreground/10"
            >
              <span className="font-medium">{s.label}</span>
              <span className="text-muted-foreground">
                {formatBRL(s.priceCents)}
              </span>
            </span>
          ))}
        </div>

        <h2 className="mt-7 text-base font-semibold">
          Como você quer começar?
        </h2>
        <div className={cn("mt-3 grid gap-3", hasDesigns && "sm:grid-cols-2")}>
          {hasDesigns && (
            <a
              href="#modelos"
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[oklch(0.68_0.15_35)] p-5 text-primary-foreground shadow-lg shadow-primary/20 transition active:scale-[0.99]"
            >
              <LayoutGrid className="size-7" />
              <p className="mt-3 text-lg font-bold">Explorar modelos prontos</p>
              <p className="mt-0.5 text-sm text-primary-foreground/85">
                {data.totalDesigns} capas da loja para você deixar do seu jeito:
                textos, fontes, cores, arame e tudo mais
              </p>
              <Sparkles className="absolute -top-2 -right-2 size-20 opacity-15 transition group-hover:rotate-12" />
            </a>
          )}
          <Link
            href={`${customize}?modo=diy`}
            className="group relative overflow-hidden rounded-2xl bg-background p-5 ring-1 ring-foreground/10 shadow-sm transition hover:ring-primary/40 active:scale-[0.99]"
          >
            <ImagePlus className="size-7 text-primary" />
            <p className="mt-3 text-lg font-bold">Faça você mesmo</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Tudo o que o modelo pronto tem, e você usa a sua própria foto ou
              imagem como capa
            </p>
          </Link>
        </div>

        {hasDesigns && (
          <section id="modelos" className="scroll-mt-16 pt-9">
            {data.featured.length > 0 && (
              <>
                <h2 className="text-base font-semibold">Destaques</h2>
                <div className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
                  {data.featured.map((c) => (
                    <DesignCard
                      key={c.id}
                      card={c}
                      href={`${customize}?modelo=${c.id}`}
                      aspect={data.aspect}
                      sizes="40vw"
                      className="w-[40%] shrink-0 snap-start sm:w-44"
                    />
                  ))}
                </div>
              </>
            )}

            <h2 className="mt-6 text-base font-semibold">Todos os modelos</h2>
            {data.themes.length > 0 && (
              <nav
                aria-label="Temas"
                className="sticky top-14 z-20 -mx-4 mt-2 flex gap-2 overflow-x-auto bg-[oklch(0.985_0.004_40)]/95 px-4 py-2.5 backdrop-blur [scrollbar-width:none]"
              >
                {[{ id: null, name: "Todos" }, ...data.themes].map((t) => {
                  const active = t.id === themeId;
                  return (
                    <Link
                      key={t.id ?? "all"}
                      href={
                        t.id
                          ? `${base}?tema=${t.id}#modelos`
                          : `${base}#modelos`
                      }
                      scroll={false}
                      replace
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "shrink-0 rounded-full px-4 py-2 text-sm font-medium transition active:scale-95",
                        active
                          ? "bg-foreground text-background"
                          : "bg-background ring-1 ring-foreground/10 hover:bg-muted",
                      )}
                    >
                      {t.name}
                    </Link>
                  );
                })}
              </nav>
            )}
            <div className="mt-3">
              <DesignGrid
                key={themeId ?? "all"}
                initial={first.cards}
                initialNextOffset={first.nextOffset}
                aspect={data.aspect}
                hrefBase={`${customize}?modelo=`}
                loadMore={loadMoreDesigns.bind(
                  null,
                  store.slug,
                  productId,
                  themeId,
                )}
              />
            </div>
          </section>
        )}
      </main>
      <StoreFooter />
    </>
  );
}
