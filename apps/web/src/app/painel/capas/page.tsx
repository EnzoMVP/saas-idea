import { cn } from "cn";
import { Loader2Icon, UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FeaturedPanel } from "@/components/cover-library/featured-panel";
import { LibraryView } from "@/components/cover-library/library-view";
import { ThemesPanel } from "@/components/cover-library/themes-panel";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { featuredCounts, getLibrary } from "@/lib/catalog/library";

export const metadata: Metadata = { title: "Capas" };

const TABS = [
  { id: "capas", label: "Capas" },
  { id: "contracapas", label: "Contracapas" },
  { id: "temas", label: "Temas" },
  { id: "destaques", label: "Destaques" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function CoversPage(props: PageProps<"/painel/capas">) {
  const { aba } = await props.searchParams;
  const tab: Tab = TABS.some((t) => t.id === aba) ? (aba as Tab) : "capas";
  const { store } = await requireSeller();
  const [library, counts] = await Promise.all([
    getLibrary(store.id),
    tab === "destaques" ? featuredCounts(store.id) : Promise.resolve({}),
  ]);
  const running = library.imports.filter(
    (i) => i.status === "uploading" || i.status === "processing",
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Capas</h1>
          <p className="text-sm text-muted-foreground">
            {library.counts.cover.toLocaleString("pt-BR")} capas ·{" "}
            {library.counts.back.toLocaleString("pt-BR")} contracapas
          </p>
        </div>
        <Link
          href={`/painel/capas/enviar${tab === "contracapas" ? "?tipo=contracapa" : ""}`}
          className={buttonVariants({ className: "h-11 px-5" })}
          data-tour="covers-upload"
        >
          <UploadIcon /> Enviar
        </Link>
      </header>

      {running.map((i) => (
        <Link
          key={i.id}
          href={`/painel/capas/importacoes/${i.id}`}
          className="flex items-center gap-3 rounded-xl border bg-accent/40 p-3 text-sm"
        >
          <Loader2Icon className="size-5 shrink-0 animate-spin text-primary" />
          <span className="flex-1">
            {i.total > 0
              ? `Preparando capas: ${(i.processed + i.failed).toLocaleString("pt-BR")} de ${i.total.toLocaleString("pt-BR")}`
              : "Recebendo um envio…"}
          </span>
          <span className="font-medium text-primary">Ver</span>
        </Link>
      ))}

      <nav
        aria-label="Seções da biblioteca"
        className="-mx-4 flex gap-1 overflow-x-auto border-b px-4"
      >
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={
              t.id === "capas" ? "/painel/capas" : `/painel/capas?aba=${t.id}`
            }
            aria-current={t.id === tab ? "page" : undefined}
            className={cn(
              "-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap",
              t.id === tab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "capas" && (
        <LibraryView
          usage="cover"
          arts={library.arts}
          themes={library.themes}
          products={library.products}
        />
      )}
      {tab === "contracapas" && (
        <LibraryView
          usage="back"
          arts={library.arts}
          themes={library.themes}
          products={library.products}
        />
      )}
      {tab === "temas" && (
        <ThemesPanel themes={library.themes} arts={library.arts} />
      )}
      {tab === "destaques" &&
        (library.products.some((p) => p.active) ? (
          <FeaturedPanel products={library.products} counts={counts} />
        ) : (
          <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
            Crie um produto para escolher os destaques dele.
          </p>
        ))}
    </div>
  );
}
