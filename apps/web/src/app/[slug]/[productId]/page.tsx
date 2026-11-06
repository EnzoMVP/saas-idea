import { ArrowRight, Check, LayoutGrid, Palette, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DesignCard,
  DesignGrid,
  ExploreCoversCard,
} from "@/components/storefront/design-grid";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreSearch } from "@/components/storefront/store-search";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { ThemeRail } from "@/components/storefront/theme-rail";
import { getProductPage, isUuid, listDesigns } from "@/lib/storefront/catalog";
import { formatBRL } from "@/lib/storefront/format";
import { firstParam, loadStorePage, queryString } from "@/lib/storefront/page";
import { cleanSearchQuery } from "@/lib/storefront/search";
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
  const q = cleanSearchQuery(firstParam(sp.q));
  const first =
    data.totalDesigns > 0
      ? await listDesigns(store.id, productId, themeId, q, 0)
      : { cards: [], nextOffset: null };
  const base = `/${store.slug}/${productId}`;
  const customize = `${base}/personalizar`;
  const hasDesigns = data.totalDesigns > 0;
  const activeTheme = data.themes.find((t) => t.id === themeId) ?? null;
  const themeHref = (id: string | null) => {
    const p = new URLSearchParams();
    if (id) p.set("tema", id);
    if (q) p.set("q", q);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const searchHint = data.themes
    .slice(0, 2)
    .map((t) => t.name.toLowerCase())
    .join(", ");
  const diyChoices = [
    data.totalCovers > 0
      ? `Qualquer uma das ${data.totalCovers} capas da loja, ou a sua foto`
      : "A sua foto como capa",
    ...(data.sizes.length > 1 ? [`${data.sizes.length} tamanhos`] : []),
    ...data.materials.map((m) => m.label),
  ];
  const plural = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`;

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

        <h2 className="mt-8 text-lg font-bold tracking-tight">
          Como você quer começar?
        </h2>
        <div
          className={cn(
            "mt-3 grid gap-3",
            hasDesigns && "sm:grid-cols-2 sm:items-stretch",
          )}
        >
          {hasDesigns && (
            <a
              href="#modelos"
              className="group relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[oklch(0.68_0.15_35)] p-5 text-primary-foreground shadow-lg shadow-primary/20 transition active:scale-[0.99]"
            >
              <Sparkles className="absolute -top-3 -right-3 size-24 opacity-15 transition group-hover:rotate-12" />
              <span className="flex size-11 items-center justify-center rounded-2xl bg-white/20">
                <LayoutGrid className="size-6" />
              </span>
              <p className="mt-3 text-lg font-bold">Explorar modelos prontos</p>
              <p className="mt-1 text-sm leading-relaxed text-primary-foreground/90">
                Capas da loja com os textos já no lugar. É só trocar pelo seu
                nome e ajustar o que quiser: fontes, cores, arame e tudo mais.
              </p>
              <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-sm font-semibold">
                <span className="text-primary-foreground/85">
                  {plural(data.totalDesigns, "modelo", "modelos")}
                  {data.themes.length > 0 &&
                    ` em ${plural(data.themes.length, "tema", "temas")}`}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5">
                  Ver modelos
                  <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                </span>
              </span>
            </a>
          )}
          <Link
            href={`${customize}?modo=diy`}
            className="group flex flex-col rounded-3xl bg-background p-5 shadow-sm ring-1 ring-foreground/10 transition hover:ring-primary/40 active:scale-[0.99]"
          >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Palette className="size-6" />
            </span>
            <p className="mt-3 text-lg font-bold">Faça você mesmo</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Monte do zero, escolhendo entre tudo o que a loja oferece:
            </p>
            <ul className="mt-3 grid gap-1.5 text-sm">
              {diyChoices.map((c) => (
                <li key={c} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
            <span className="mt-auto flex justify-end pt-4">
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1.5 text-sm font-semibold text-background">
                Começar do zero
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </span>
            </span>
          </Link>
        </div>

        {hasDesigns && (
          <section id="modelos" className="scroll-mt-16 pt-10">
            <h2 className="text-xl font-bold tracking-tight">
              Modelos prontos
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Toque em um modelo para personalizar do seu jeito.
            </p>
            <StoreSearch
              action={base}
              defaultValue={q}
              scroll={false}
              label="Buscar modelos"
              placeholder={
                searchHint
                  ? `Buscar modelos (ex.: ${searchHint})`
                  : "Buscar modelos"
              }
              className="mt-4"
            />
            {data.themes.length > 0 && (
              <ThemeRail
                themes={data.themes}
                activeId={themeId}
                total={data.totalDesigns}
                hrefFor={themeHref}
              />
            )}

            {!q && !themeId && data.featured.length > 0 && (
              <>
                <h3 className="mt-5 flex items-center gap-1.5 text-base font-semibold">
                  <Sparkles className="size-4 text-primary" />
                  Destaques
                </h3>
                <div className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-2 [scrollbar-width:none]">
                  {data.featured.map((c) => (
                    <DesignCard
                      key={c.id}
                      card={c}
                      href={`${customize}?modelo=${c.id}`}
                      aspect={data.aspect}
                      fonts={data.fonts}
                      sizes="40vw"
                      className="w-[40%] shrink-0 snap-start sm:w-44"
                    />
                  ))}
                </div>
              </>
            )}

            <div className="mt-6 flex items-baseline justify-between gap-3">
              <h3 className="min-w-0 truncate text-base font-semibold">
                {q
                  ? `Resultados para “${q}”`
                  : (activeTheme?.name ?? "Todos os modelos")}
              </h3>
              {!q && (
                <span className="shrink-0 text-sm text-muted-foreground">
                  {plural(
                    activeTheme?.count ?? data.totalDesigns,
                    "modelo",
                    "modelos",
                  )}
                </span>
              )}
            </div>
            <div className="mt-3">
              <DesignGrid
                key={`${themeId ?? "all"}|${q ?? ""}`}
                initial={first.cards}
                initialNextOffset={first.nextOffset}
                aspect={data.aspect}
                hrefBase={`${customize}?modelo=`}
                fonts={data.fonts}
                leading={
                  q ? undefined : (
                    <ExploreCoversCard
                      href={`${customize}?modo=diy${themeId ? `&tema=${themeId}` : ""}`}
                      themeName={activeTheme?.name ?? null}
                      coverCount={activeTheme ? null : data.totalCovers}
                      thumbs={first.cards.slice(0, 3).map((c) => c.imageUrl)}
                    />
                  )
                }
                emptyText={
                  q
                    ? `Nenhum modelo encontrado para “${q}”${activeTheme ? ` em ${activeTheme.name}` : ""}. Tente outra palavra.`
                    : undefined
                }
                loadMore={loadMoreDesigns.bind(
                  null,
                  store.slug,
                  productId,
                  themeId,
                  q,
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
