// Produto no painel: os modelos prontos que a cliente vê, com o mini 3D, e "Criar novo modelo".
import { AlertTriangleIcon, EyeOffIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import type { FontOption } from "@/components/editor";
import { ModelMockup } from "@/components/storefront/model-mockup";
import type { PanelModelView } from "@/lib/storefront/catalog";
import { cn } from "@/lib/utils";

export function ModelsCard({
  productId,
  models,
  fonts,
}: {
  productId: string;
  models: PanelModelView[];
  fonts: FontOption[];
}) {
  const base = `/painel/produtos/${productId}/modelos`;
  const visible = models.filter((m) => m.visible).length;
  return (
    // Título e âncora (#modelos) vêm da seção minimizável da página do produto.
    <div className="min-w-0 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-muted-foreground">
          A cliente escolhe um e personaliza dentro do que as especificações do
          produto deixam. Não precisa de um modelo por capa: no “Faça você
          mesmo” ela monta do zero com qualquer capa sua.
          {models.length > 0 && ` ${visible} na loja.`}
        </p>
        <Link
          href={`${base}/novo`}
          data-tour="model-new"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.98]"
        >
          <PlusIcon className="size-4" />
          Criar novo modelo
        </Link>
      </div>
      {visible === 0 && (
        <p className="mb-4 flex gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          Crie pelo menos um modelo pronto: sem modelo, este produto não aparece
          na sua loja.
        </p>
      )}
      {models.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-4">
          {models.map((m) => (
            <li key={m.id} className="min-w-0">
              <Link href={`${base}/${m.id}`} className="group block">
                <div
                  className={cn(
                    "relative aspect-[4/5] overflow-hidden rounded-2xl bg-[radial-gradient(120%_90%_at_50%_15%,#fff_0%,oklch(0.95_0.012_40)_70%)] ring-1 ring-foreground/5 transition group-hover:ring-primary/40",
                    !m.visible && "opacity-55",
                  )}
                >
                  {m.mockup ? (
                    <ModelMockup
                      mockup={m.mockup}
                      fonts={fonts}
                      thumbUrl={m.imageUrl}
                      className="absolute inset-0 px-[10%] pt-[6%] pb-[12%]"
                    />
                  ) : null}
                  {!m.visible && (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/95 px-2 py-0.5 text-xs font-medium shadow-sm">
                      <EyeOffIcon className="size-3" />
                      Fora da loja
                    </span>
                  )}
                </div>
                <p className="mt-2 truncate text-sm font-semibold">{m.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.themeName ?? "Sem categoria"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
