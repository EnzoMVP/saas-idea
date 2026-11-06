// Layout padrão do texto do produto (até 5 caixas), aplicado a todos os modelos prontos do produto.
import { schema, withStore } from "@capaki/db";
import { MAX_TEXT_BOXES } from "@capaki/print-engine";
import { and, asc, desc, eq } from "drizzle-orm";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSeller } from "@/lib/auth/session";
import { listFontsForStore } from "@/lib/fonts/server";
import { LayoutEditor } from "./layout-editor";

export const metadata: Metadata = { title: "Layout padrão do texto" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProductLayoutPage({
  params,
}: PageProps<"/painel/produtos/[productId]/layout">) {
  const { productId } = await params;
  if (!UUID.test(productId)) notFound();
  const { store } = await requireSeller();
  const [product] = await withStore(store.id, (tx) =>
    tx
      .select({
        id: schema.products.id,
        name: schema.products.name,
        layout: schema.products.defaultTextLayout,
      })
      .from(schema.products)
      .where(eq(schema.products.id, productId)),
  );
  if (!product) notFound();
  const [size] = await withStore(store.id, (tx) =>
    tx
      .select({
        label: schema.productSizes.label,
        printSpec: schema.productSizes.printSpec,
      })
      .from(schema.productSizes)
      .where(
        and(
          eq(schema.productSizes.productId, product.id),
          eq(schema.productSizes.active, true),
        ),
      )
      .orderBy(
        desc(schema.productSizes.isDefault),
        asc(schema.productSizes.position),
      )
      .limit(1),
  );
  const fonts = await listFontsForStore(
    store.id,
    product.layout.map((b) => b.fontId),
  );

  return (
    <div className="mx-auto grid max-w-3xl grid-cols-1 gap-5">
      <Link
        href={`/painel/produtos/${product.id}`}
        className="inline-flex h-10 items-center gap-1 justify-self-start text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {product.name}
      </Link>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">
          Layout padrão do texto
        </h1>
        <p className="text-sm text-muted-foreground">
          Onde ficam o nome, o ano e as outras frases em todas as capas de{" "}
          {product.name}. Até {MAX_TEXT_BOXES} caixas de texto.
        </p>
      </header>
      <div className="rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-semibold">É o ponto de partida da cliente</p>
        <p className="mt-1">
          Nos modelos prontos, a cliente começa com estas caixas (ex.: “Seu nome
          aqui” vira “Ana Clara”). O quanto ela muda (só as palavras ou tudo) é
          definido em{" "}
          <Link
            href={`/painel/produtos/${product.id}#o-que-a-cliente-muda`}
            className="font-medium underline underline-offset-4"
          >
            O que a cliente muda
          </Link>
          , e vale para todos os modelos. Toque numa caixa e desligue “A cliente
          pode trocar este texto” para deixá-la fixa (ex.: o ano). Só a capa é
          sua; para usar a própria imagem ela escolhe “Faça você mesmo”.{" "}
          <Link
            href="/painel/loja/fontes"
            className="font-medium underline underline-offset-4"
          >
            Quer outra fonte?
          </Link>
        </p>
      </div>
      {size ? (
        <>
          <p className="text-sm text-muted-foreground">
            Mostrando no tamanho {size.label}.
          </p>
          <LayoutEditor
            productId={product.id}
            spec={size.printSpec}
            initial={product.layout}
            fonts={fonts}
          />
        </>
      ) : (
        <p className="rounded-3xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Adicione um tamanho ao produto para montar o layout.
        </p>
      )}
    </div>
  );
}
