// Textos de um modelo pronto (capa × produto), no mesmo editor da cliente (§6.6).
import { MAX_TEXT_BOXES } from "@capaki/print-engine";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignLayoutEditor } from "@/components/cover-library/design-layout-editor";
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
      <section
        className="rounded-2xl border bg-card p-4 text-sm"
        data-testid="inherited-rules"
      >
        <h2 className="font-semibold">Herdado do produto</h2>
        <ul className="mt-2 grid gap-1 text-muted-foreground">
          <li>
            Textos:{" "}
            {rules.texts === "words"
              ? "a cliente troca só as palavras."
              : "a cliente muda tudo (texto, lugar, fonte, cor, tamanho)."}
          </li>
          <li>
            Enquadramento da capa:{" "}
            {rules.coverAdjust ? "a cliente ajusta." : "fica como você deixou."}
          </li>
          <li>
            Opções:{" "}
            {data.fixedGroupNames.length === 0
              ? "a cliente escolhe todas."
              : `fixas no padrão: ${data.fixedGroupNames.join(", ")}.`}
          </li>
          <li>
            Neste modelo você pode deixar mais textos fixos (toque num texto);
            os fixos do produto continuam fixos.
          </li>
        </ul>
        <Link
          href={`${productHref}#o-que-a-cliente-muda`}
          className="mt-1 inline-flex h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          Mudar nas especificações do produto
        </Link>
      </section>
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
          />
        </>
      )}
    </div>
  );
}
