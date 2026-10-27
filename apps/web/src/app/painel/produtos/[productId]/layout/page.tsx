// Layout padrão do texto do produto (até 5 caixas), aplicado a todos os modelos prontos do produto.
//
// TODO(integração): o editor de capa (`@/components/editor`, contrato em components/editor/contract.ts)
// ainda não existe neste branch. Para ligar:
//   1. Criar um componente cliente aqui (ex.: ./layout-editor.tsx) que renderiza
//      <CoverEditor mode="seller" spec={defaultSize.printSpec} value={design} onChange={setDesign}
//        fonts={fonts} images={{}} />
//      com `design = { background: { kind: "solid", colorHex: "#f3e8ea" }, textBoxes: product.defaultTextLayout,
//      backCover: { kind: "same_as_front" } }`.
//   2. Salvar com uma Server Action que grava `products.default_text_layout = design.textBoxes`
//      (validar MAX_TEXT_BOXES e clampTextBox do @capaki/print-engine) via withStore.
//   3. `fonts` vem do módulo de fontes (FontOption[]).
import { schema, withStore } from "@capaki/db";
import { MAX_TEXT_BOXES } from "@capaki/print-engine";
import { eq } from "drizzle-orm";
import { ArrowLeftIcon, TypeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSeller } from "@/lib/auth/session";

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
      <section
        data-testid="layout-editor-placeholder"
        className="grid justify-items-center gap-3 rounded-3xl border-2 border-dashed bg-card p-8 text-center"
      >
        <TypeIcon className="size-10 text-primary/60" />
        <p className="font-semibold">O editor de texto chega em breve</p>
        <p className="max-w-md text-sm text-muted-foreground">
          {product.layout.length > 0
            ? `Este produto já tem ${product.layout.length} ${product.layout.length === 1 ? "caixa" : "caixas"} de texto: ${product.layout.map((b) => `“${b.text}”`).join(", ")}.`
            : "Este produto ainda não tem caixas de texto padrão."}
        </p>
      </section>
    </div>
  );
}
