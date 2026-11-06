// Lista de produtos da loja (ativos e arquivados).
import { schema, withStore } from "@capaki/db";
import { cn } from "cn";
import { asc, count, inArray } from "drizzle-orm";
import {
  ArchiveIcon,
  BookOpenIcon,
  ChevronRightIcon,
  PlusIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { formatBrl } from "@/lib/panel/money";
import { PRODUCT_KIND_LABELS } from "@/lib/panel/product-input";
import { imageUrl } from "@/lib/panel/store-data";
import { ProductOrderButtons } from "./product-order-buttons";

export const metadata: Metadata = { title: "Produtos" };

export default async function ProductsPage() {
  const { store } = await requireSeller();
  const { products, sizes, groupCounts } = await withStore(
    store.id,
    async (tx) => {
      const products = await tx
        .select()
        .from(schema.products)
        .orderBy(asc(schema.products.position), asc(schema.products.createdAt));
      const ids = products.map((p) => p.id);
      const sizes = ids.length
        ? await tx
            .select()
            .from(schema.productSizes)
            .where(inArray(schema.productSizes.productId, ids))
            .orderBy(asc(schema.productSizes.position))
        : [];
      const groupCounts = ids.length
        ? await tx
            .select({ productId: schema.optionGroups.productId, n: count() })
            .from(schema.optionGroups)
            .where(inArray(schema.optionGroups.productId, ids))
            .groupBy(schema.optionGroups.productId)
        : [];
      return { products, sizes, groupCounts };
    },
  );
  const photos = await Promise.all(products.map((p) => imageUrl(p.photoKey)));
  const active = products.filter((p) => p.active);
  const archived = products.filter((p) => !p.active);

  function row(
    product: (typeof products)[number],
    index: number,
    list: typeof products,
  ) {
    const own = sizes.filter((s) => s.productId === product.id);
    const prices = own.map((s) => s.priceCents);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const groups = groupCounts.find((g) => g.productId === product.id)?.n ?? 0;
    const photo = photos[products.indexOf(product)];
    return (
      <li
        key={product.id}
        className="flex items-center gap-2 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-foreground/5"
      >
        <Link
          href={`/painel/produtos/${product.id}`}
          data-tour="product-card"
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 text-primary">
            {photo ? (
              // biome-ignore lint/performance/noImgElement: URL assinada temporária
              <img src={photo} alt="" className="size-full object-cover" />
            ) : (
              <BookOpenIcon className="size-6" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-semibold">{product.name}</span>
              <Badge variant="secondary" className="shrink-0">
                {PRODUCT_KIND_LABELS[product.kind]}
              </Badge>
            </span>
            <span className="mt-0.5 block truncate text-sm text-muted-foreground">
              {own.map((s) => s.label).join(" · ") || "Sem tamanhos"}
            </span>
            <span className="block text-xs text-muted-foreground">
              {prices.length
                ? min === max
                  ? formatBrl(min)
                  : `${formatBrl(min)} a ${formatBrl(max)}`
                : ""}
              {groups
                ? ` · ${groups} ${groups === 1 ? "grupo" : "grupos"} de opções`
                : ""}
            </span>
          </span>
          <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
        </Link>
        {product.active && list.length > 1 ? (
          <ProductOrderButtons
            productId={product.id}
            first={index === 0}
            last={index === list.length - 1}
          />
        ) : null}
      </li>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Produtos</h1>
          <p className="text-sm text-muted-foreground">
            Tamanhos, preços e opções que a cliente escolhe, montados com os
            seus{" "}
            <Link
              href="/painel/materiais"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              materiais
            </Link>
            .
          </p>
        </div>
        <Link
          href="/painel/produtos/novo"
          data-tour="product-new"
          className={cn(
            buttonVariants(),
            "h-11 rounded-xl px-4 text-base font-semibold",
          )}
        >
          <PlusIcon />
          Novo produto
        </Link>
      </header>

      {active.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-3xl border-2 border-dashed p-8 text-center">
          <BookOpenIcon className="size-10 text-primary/60" />
          <p className="font-semibold">Nenhum produto ainda</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Crie sua primeira agenda, caderno ou planner. Os tamanhos já vêm com
            as medidas certas.
          </p>
          <Link
            href="/painel/produtos/novo"
            data-tour="product-new"
            className={cn(buttonVariants(), "h-11 rounded-xl px-4")}
          >
            Criar produto
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {active.map((p, i) => row(p, i, active))}
        </ul>
      )}

      {archived.length > 0 ? (
        <details className="group">
          <summary className="flex h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
            <ArchiveIcon className="size-4" />
            Arquivados ({archived.length})
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-3 opacity-75">
            {archived.map((p, i) => row(p, i, archived))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
