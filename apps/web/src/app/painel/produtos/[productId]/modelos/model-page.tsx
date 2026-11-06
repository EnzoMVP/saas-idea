// Moldura das telas "Criar novo modelo" e "Editar modelo".
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModelEditor } from "@/components/panel/products/model-editor";
import { requireSeller } from "@/lib/auth/session";
import { getModelEditorData } from "@/lib/storefront/catalog";

export async function ModelPage({
  productId,
  designId,
}: {
  productId: string;
  designId: string | null;
}) {
  const { store } = await requireSeller();
  const data = await getModelEditorData(store.id, productId, designId);
  if (!data) notFound();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Link
        href={`/painel/produtos/${productId}#modelos`}
        className="inline-flex h-10 items-center gap-1 self-start text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {data.product.name}
      </Link>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">
          {designId ? "Editar modelo" : "Criar novo modelo"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Um modelo pronto já vem montado para a cliente: capa, arame e onde vão
          os textos. Ela personaliza dentro do que as especificações do produto
          deixam.
        </p>
      </header>
      <ModelEditor data={data} />
    </div>
  );
}
