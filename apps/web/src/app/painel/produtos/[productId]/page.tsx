// Página do produto: primeiro as especificações (tamanhos, opções, dados e o que a cliente muda nos
// modelos prontos), depois os modelos prontos, que herdam tudo isso (§6.4, §6.6). As duas seções
// minimizam independentemente.
import { schema, withStore } from "@capaki/db";
import { normalizeDesignRules } from "@capaki/domain";
import { and, asc, eq, inArray } from "drizzle-orm";
import { ArchiveIcon, ArrowLeftIcon, TypeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import type { MaterialChoice } from "@/components/panel/products/add-material-dialog";
import { CollapsibleSection } from "@/components/panel/products/collapsible-section";
import { DesignRulesCard } from "@/components/panel/products/design-rules-card";
import { DetailsCard } from "@/components/panel/products/details-card";
import { ModelsCard } from "@/components/panel/products/models-card";
import { OptionGroupsCard } from "@/components/panel/products/option-groups-card";
import { ProductCoverCard } from "@/components/panel/products/product-cover-card";
import { SizesCard } from "@/components/panel/products/sizes-card";
import type { BackArt, EditorGroup } from "@/components/panel/products/types";
import { requireSeller } from "@/lib/auth/session";
import { listFontsForStore } from "@/lib/fonts/server";
import {
  isOptionMaterial,
  MATERIAL_KIND_LABELS,
  planMaterialForProduct,
} from "@/lib/panel/material-plan";
import { selectMaterials } from "@/lib/panel/materials-server";
import { imageUrl } from "@/lib/panel/store-data";
import { listPanelModels } from "@/lib/storefront/catalog";

export const metadata: Metadata = { title: "Editar produto" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Card({
  id,
  title,
  description,
  action,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="min-w-0 scroll-mt-20 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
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
    const materials = await selectMaterials(tx);
    return { product, sizes, groups, options, backArts, themes, materials };
  });
  if (!data) notFound();
  const { product, sizes, groups, options, backArts, themes } = data;
  const rules = normalizeDesignRules(product.designRules);
  // "Adicionar material": o que cada material faria neste produto (entra tudo, falta algo, já está...).
  const snapshot = groups.map((g) => ({
    id: g.id,
    kind: g.kind,
    options: options
      .filter((o) => o.groupId === g.id)
      .map((o) => ({ name: o.name, wire: o.wire })),
  }));
  const materialChoices: MaterialChoice[] = data.materials
    .filter(isOptionMaterial)
    .map((m) => {
      const plan = planMaterialForProduct(m, snapshot);
      return {
        id: m.id,
        name: m.name,
        kindLabel: MATERIAL_KIND_LABELS[m.kind] ?? m.name,
        colors: m.colors,
        imageUrl: m.imageUrl,
        status:
          plan.kind === "new"
            ? "add"
            : plan.kind === "append"
              ? "more"
              : plan.kind,
        missing: plan.kind === "append" ? plan.options.length : 0,
        reason: plan.kind === "blocked" ? plan.reason : null,
      };
    });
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

      <CollapsibleSection
        id="especificacoes"
        title="Especificações do produto"
        description="Tamanhos, opções e o que a cliente pode mudar. Todos os modelos prontos seguem estas regras."
      >
        <div className="grid grid-cols-1 gap-5">
          <Card
            id="o-que-a-cliente-muda"
            title="O que a cliente muda nos modelos prontos"
            description="Vale para todos os modelos deste produto. No “Faça você mesmo” ela continua livre."
          >
            <DesignRulesCard
              productId={product.id}
              rules={rules}
              groups={editorGroups}
              lockedTexts={product.defaultTextLayout
                .filter((b) => b.locked)
                .map((b) => b.text)}
            />
          </Card>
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
              <Card
                title="Layout padrão do texto"
                description="Onde ficam o nome, o ano e as outras frases em todas as capas. Os modelos começam com ele."
              >
                <Link
                  href={`/painel/produtos/${product.id}/layout`}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-primary/5 px-4 text-sm font-medium text-primary hover:bg-primary/10"
                >
                  <TypeIcon className="size-4" />
                  Editar layout padrão do texto
                </Link>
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
              <Card
                title="Capa do produto na loja"
                description="O que aparece no produto quando a cliente entra na sua loja."
              >
                <ProductCoverCard
                  productId={product.id}
                  photoUrl={await imageUrl(product.photoKey)}
                  featuredDesignId={product.featuredDesignId}
                  models={models.map((m) => ({
                    id: m.id,
                    name: m.name,
                    imageUrl: m.imageUrl,
                    visible: m.visible,
                  }))}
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
                materials={materialChoices}
              />
            </Card>
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        id="modelos"
        title="Modelos prontos"
        badge={
          <span className="rounded-full bg-muted px-2 py-0.5 text-sm font-medium text-muted-foreground tabular-nums">
            {models.length}
          </span>
        }
        description="Montados por você. Herdam as especificações acima: a cliente muda só o que elas deixam."
      >
        <ModelsCard productId={product.id} models={models} fonts={modelFonts} />
      </CollapsibleSection>
    </div>
  );
}
