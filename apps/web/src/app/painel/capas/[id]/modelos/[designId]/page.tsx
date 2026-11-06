// Textos de um modelo pronto (capa × produto), no mesmo editor da cliente (§6.6).
import { MAX_TEXT_BOXES } from "@capaki/print-engine";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignLayoutEditor } from "@/components/cover-library/design-layout-editor";
import { InheritedRules } from "@/components/panel/products/inherited-rules";
import { requireSeller } from "@/lib/auth/session";
import { getDesignLayout } from "@/lib/catalog/library";
import { listFontsForStore } from "@/lib/fonts/server";

export const metadata: Metadata = { title: "Textos do modelo" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DesignLayoutPage(
  props: PageProps<"/painel/capas/[id]/modelos/[designId]">,
) {
  const { id, designId } = await props.params;
  const { produto } = await props.searchParams;
  if (!UUID.test(id) || !UUID.test(designId)) notFound();
  const { store } = await requireSeller();
  const data = await getDesignLayout(store.id, id, designId);
  if (!data) notFound();
  const fonts = await listFontsForStore(
    store.id,
    [...data.productLayout, ...(data.ownLayout ?? [])].map((b) => b.fontId),
  );

  // Veio da página do produto (seção "Modelos prontos"): volta para lá.
  const fromProduct = produto === data.productId;
  const productHref = `/painel/produtos/${data.productId}`;
  const { rules } = data;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Link
        href={
          fromProduct ? `${productHref}#modelos` : `/painel/capas/${data.artId}`
        }
        className="inline-flex h-10 items-center gap-1 self-start text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {fromProduct ? data.productName : "Voltar à capa"}
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">
          Textos deste modelo
        </h1>
        <p className="text-sm break-words text-muted-foreground">
          {data.fileName} em {data.productName}. Até {MAX_TEXT_BOXES} caixas de
          texto.
        </p>
      </header>
      <InheritedRules
        productId={data.productId}
        rules={rules}
        fixedGroupNames={data.fixedGroupNames}
      />
      {!data.size ? (
        <p className="rounded-3xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Adicione um tamanho ao produto para ajustar os textos.
        </p>
      ) : !data.image ? (
        <p className="rounded-3xl bg-muted p-6 text-center text-sm text-muted-foreground">
          A capa ainda está sendo preparada. Volte em instantes.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Mostrando no tamanho {data.size.label}. Nos outros tamanhos os
            textos se ajustam sozinhos.
          </p>
          <DesignLayoutEditor
            designId={data.designId}
            spec={data.size.printSpec}
            art={{
              artId: data.artId,
              pixelSize: data.image.pixelSize,
              adjust: data.adjust,
            }}
            image={data.image}
            productLayout={data.productLayout}
            ownLayout={data.ownLayout}
            rules={rules}
            fonts={fonts}
            preview={data.preview}
          />
        </>
      )}
    </div>
  );
}
