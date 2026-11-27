import { AlertTriangleIcon, TypeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CropAdjuster } from "@/components/cover-library/crop-adjuster";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { getArtDetail } from "@/lib/catalog/library";

export const metadata: Metadata = { title: "Capa" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ArtPage(props: PageProps<"/painel/capas/[id]">) {
  const { id } = await props.params;
  if (!UUID.test(id)) notFound();
  const { store } = await requireSeller();
  const detail = await getArtDetail(store.id, id);
  if (!detail) notFound();
  const { art, designs, dpi } = detail;
  const pixelSize =
    art.pixelWidth && art.pixelHeight
      ? { width: art.pixelWidth, height: art.pixelHeight }
      : null;
  const back = art.usage === "back";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Link
        href={back ? "/painel/capas?aba=contracapas" : "/painel/capas"}
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Biblioteca
      </Link>

      <header className="flex gap-4">
        <div className="aspect-[3/4] w-28 shrink-0 overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/5">
          {art.thumbUrl && (
            // biome-ignore lint/performance/noImgElement: miniatura já otimizada e servida pela rota /m com cache longo
            <img
              src={art.thumbUrl}
              alt={art.fileName}
              className="size-full object-cover"
            />
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold break-words">{art.fileName}</h1>
          <p className="text-sm text-muted-foreground">
            {back ? "Contracapa" : "Capa"}
            {pixelSize &&
              ` · ${pixelSize.width.toLocaleString("pt-BR")} × ${pixelSize.height.toLocaleString("pt-BR")} px`}
          </p>
          {art.status === "failed" && (
            <p className="text-sm text-destructive">
              {art.error ?? "Não conseguimos preparar esta capa."}
            </p>
          )}
          {(art.status === "processing" || art.status === "uploading") && (
            <p className="text-sm text-muted-foreground">
              Ainda preparando. Volte em instantes.
            </p>
          )}
        </div>
      </header>

      {art.qualityNotes.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <h2 className="flex items-center gap-2 font-semibold">
            <AlertTriangleIcon className="size-4" aria-hidden />
            Qualidade do arquivo
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            {art.qualityNotes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      {dpi.length > 0 && (
        <section className="space-y-2 rounded-2xl border bg-card p-4">
          <h2 className="font-semibold">Resolução por tamanho</h2>
          <p className="text-sm text-muted-foreground">
            Com o enquadramento automático. Abaixo de 200 DPI a impressão pode
            sair borrada.
          </p>
          <ul className="divide-y text-sm">
            {dpi.map((d) => (
              <li
                key={d.sizeId}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span>
                  {d.productName} {d.sizeLabel}
                </span>
                <span
                  className={
                    d.low
                      ? "inline-flex items-center gap-1 font-medium text-amber-700"
                      : "text-muted-foreground"
                  }
                >
                  {d.low && <AlertTriangleIcon className="size-4" />}
                  {d.dpi} DPI
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!back && pixelSize && art.webUrl && designs.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-semibold">Modelos</h2>
            <p className="text-sm text-muted-foreground">
              Esta capa vira um modelo em cada produto. Ajuste os textos de um
              modelo quando precisar e, no enquadramento, arraste e aproxime
              onde o corte automático não ficou bom (vale só para aquele
              tamanho).
            </p>
          </div>
          {designs.map((d) => (
            <div
              key={d.designId}
              className="space-y-3 rounded-2xl border bg-card p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="font-medium">
                    {d.productName}
                    {!d.active && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        fora deste produto
                      </span>
                    )}
                  </h3>
                  <p
                    className="flex items-center gap-1.5 text-sm text-muted-foreground"
                    data-testid="design-layout-kind"
                  >
                    {d.customLayout ? (
                      <Badge variant="secondary">Textos próprios</Badge>
                    ) : (
                      "Textos do layout padrão do produto"
                    )}
                  </p>
                </div>
                <Link
                  href={`/painel/capas/${art.id}/modelos/${d.designId}`}
                  className={buttonVariants({
                    variant: "outline",
                    className: "h-11 w-full sm:w-auto",
                  })}
                >
                  <TypeIcon className="size-4" />
                  Ajustar textos deste modelo
                </Link>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                {d.sizes.map((s) => (
                  <div key={s.sizeId} className="space-y-2">
                    <p className="text-sm font-medium">{s.sizeLabel}</p>
                    <CropAdjuster
                      designId={d.designId}
                      sizeId={s.sizeId}
                      spec={s.printSpec}
                      imageUrl={art.webUrl as string}
                      pixelSize={pixelSize}
                      initial={d.adjustBySize[s.sizeId]}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
