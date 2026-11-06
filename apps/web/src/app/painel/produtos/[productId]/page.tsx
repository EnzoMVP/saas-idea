// Editar produto: dados, tamanhos (gabarito + preço) e grupos de opções.
import { schema, withStore } from "@capaki/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import { ArchiveIcon, ArrowLeftIcon, TypeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DetailsCard } from "@/components/panel/products/details-card";
import { ModelsCard } from "@/components/panel/products/models-card";
import { OptionGroupsCard } from "@/components/panel/products/option-groups-card";
import { SizesCard } from "@/components/panel/products/sizes-card";
import type { BackArt, EditorGroup } from "@/components/panel/products/types";
import { requireSeller } from "@/lib/auth/session";
import { listFontsForStore } from "@/lib/fonts/server";
import { imageUrl } from "@/lib/panel/store-data";
import { listPanelModels } from "@/lib/storefront/catalog";

export const metadata: Metadata = { title: "Editar produto" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Card({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function ProductPage({
  params,
}: PageProps<"/painel/produtos/[productId]">) {
  const { productId } = await params;
  if (!UUID.test(productId)) notFound();
  const { store } = await requireSeller();

  const data = await withStore(store.id, async (tx) => {
    const [product] = await tx
      .select()
      .from(schema.products)
      .where(eq(schema.products.id, productId));
    if (!product) return null;
    const sizes = await tx
      .select()
      .from(schema.productSizes)
      .where(eq(schema.productSizes.productId, productId))
      .orderBy(
        asc(schema.productSizes.position),
        asc(schema.productSizes.createdAt),
      );
    const groups = await tx
      .select()
      .from(schema.optionGroups)
      .where(eq(schema.optionGroups.productId, productId))
      .orderBy(
        asc(schema.optionGroups.position),
        asc(schema.optionGroups.createdAt),
      );
    const options = groups.length
      ? await tx
          .select()
          .from(schema.options)
          .where(
            inArray(
              schema.options.groupId,
              groups.map((g) => g.id),
            ),
          )
          .orderBy(asc(schema.options.position), asc(schema.options.createdAt))
      : [];
    const backArts = await tx
      .select({
        id: schema.coverArts.id,
        fileName: schema.coverArts.fileName,
        thumbKey: schema.coverArts.thumbKey,
      })
      .from(schema.coverArts)
      .where(
        and(
          eq(schema.coverArts.usage, "back"),
          eq(schema.coverArts.status, "ready"),
        ),
      )
      .orderBy(asc(schema.coverArts.createdAt));
    const themes = await tx
      .select({ id: schema.themes.id, name: schema.themes.name })
      .from(schema.themes)
      .orderBy(asc(schema.themes.position), asc(schema.themes.name));
    return { product, sizes, groups, options, backArts, themes };
  });
  if (!data) notFound();
  const { product, sizes, groups, options, backArts, themes } = data;
  const models = await listPanelModels(store.id, product.id);
  const modelFonts = await listFontsForStore(
    store.id,
    models.flatMap((m) => m.mockup?.textBoxes.map((b) => b.fontId) ?? []),
  );

  const editorGroups: EditorGroup[] = await Promise.all(
    groups.map(async (group) => ({
      id: group.id,
      name: group.name,
      kind: group.kind,
      defaultOptionId: group.defaultOptionId,
      options: await Promise.all(
        options
          .filter((o) => o.groupId === group.id)
          .map(async (o) => ({
            id: o.id,
            name: o.name,
            colorHex: o.colorHex,
            backCover: o.backCover,
            photoUrl: await imageUrl(o.photoKey),
            spreadUrl: await imageUrl(o.spreadImageKey),
            patternUrl: await imageUrl(o.patternImageKey),
            interiorLayout: o.interiorLayout,
            themeId: o.themeId,
          })),
      ),
    })),
  );
  // Miniaturas por URL assinada (a rota de mídia /m/ ainda não existe neste módulo).
  const arts: BackArt[] = await Promise.all(
    backArts.map(async (a) => ({
      id: a.id,
      fileName: a.fileName,
      thumbUrl: await imageUrl(a.thumbKey),
    })),
  );

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/painel/produtos"
          className="inline-flex h-10 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          Produtos
        </Link>
        <Link
          href={`/painel/produtos/${product.id}/layout`}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-primary hover:bg-primary/5"
        >
          <TypeIcon className="size-4" />
          Layout padrão do texto
        </Link>
      </div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{product.name}</h1>
        {!product.active ? (
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
            <ArchiveIcon className="size-4" />
            Arquivado: não aparece na loja
          </p>
        ) : null}
      </header>

      <ModelsCard productId={product.id} models={models} fonts={modelFonts} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        <div className="grid grid-cols-1 gap-5">
          <Card
            title="Tamanhos e preços"
            description="Cada tamanho tem seu gabarito, tipo de capa e preço."
          >
            <SizesCard
              productId={product.id}
              sizes={sizes.map((s) => ({
                id: s.id,
                label: s.label,
                presetKey: s.presetKey,
                priceCents: s.priceCents,
                printSpec: s.printSpec,
                isDefault: s.isDefault,
              }))}
            />
          </Card>
          <Card title="Dados do produto">
            <DetailsCard
              product={{
                id: product.id,
                name: product.name,
                kind: product.kind,
                description: product.description,
                active: product.active,
                photoUrl: await imageUrl(product.photoKey),
              }}
            />
          </Card>
        </div>
        <Card
          title="Opções"
          description="O que a cliente escolhe além da capa. A estrela marca a opção que já vem escolhida."
        >
          <OptionGroupsCard
            productId={product.id}
            groups={editorGroups}
            backArts={arts}
            themes={themes}
          />
        </Card>
      </div>
    </div>
  );
}
