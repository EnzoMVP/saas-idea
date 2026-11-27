"use client";

// Imagem do produto na loja (§6.6): o que aparece no card do produto quando a cliente entra na loja.
// Três escolhas: automática (o primeiro modelo), um dos modelos do produto, ou uma foto da vendedora.
import { cn } from "cn";
import { CheckIcon, ImageIcon, LayoutGrid, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  setProductCoverDesign,
  setProductPhoto,
} from "@/app/painel/produtos/actions";
import { ImageUpload } from "@/components/panel/image-upload";
import { useRun } from "./use-run";

export interface CoverModelOption {
  id: string;
  name: string;
  imageUrl: string;
  /** Na loja agora (ativo e com a capa pronta). */
  visible: boolean;
}

type Mode = "auto" | "design" | "photo";

export function ProductCoverCard({
  productId,
  photoUrl,
  featuredDesignId,
  models,
}: {
  productId: string;
  photoUrl: string | null;
  featuredDesignId: string | null;
  models: CoverModelOption[];
}) {
  const router = useRouter();
  const { run, pending } = useRun();
  const saved: Mode = photoUrl ? "photo" : featuredDesignId ? "design" : "auto";
  const [mode, setMode] = useState<Mode>(saved);
  const featured = models.find((m) => m.id === featuredDesignId);
  const [showAll, setShowAll] = useState(false);
  // Muitos modelos: mostra os primeiros (e o escolhido, se estiver mais para baixo).
  const PREVIEW = 8;
  const shown =
    showAll || models.length <= PREVIEW
      ? models
      : [
          ...models.slice(0, PREVIEW),
          ...(featured && !models.slice(0, PREVIEW).includes(featured)
            ? [featured]
            : []),
        ];

  const choices: { key: Mode; label: string; icon: typeof Sparkles }[] = [
    { key: "auto", label: "Automática", icon: Sparkles },
    { key: "design", label: "Um modelo", icon: LayoutGrid },
    { key: "photo", label: "Minha foto", icon: ImageIcon },
  ];

  return (
    <div className="grid min-w-0 gap-4">
      <fieldset className="grid max-w-lg grid-cols-3 gap-2">
        <legend className="sr-only">Tipo de capa</legend>
        {choices.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            disabled={pending}
            onClick={() => {
              setMode(key);
              // Automática salva na hora; as outras esperam a escolha do modelo ou o envio da foto.
              if (key === "auto" && saved !== "auto")
                void run(
                  () => setProductCoverDesign(productId, null),
                  "Capa automática: o primeiro modelo aparece na loja.",
                );
            }}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium sm:flex-row sm:text-sm",
              mode === key
                ? "border-primary bg-primary/5 text-primary ring-1 ring-primary"
                : "bg-background text-muted-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </button>
        ))}
      </fieldset>

      {mode === "auto" ? (
        <p className="text-sm text-muted-foreground">
          A loja mostra o primeiro modelo do produto (a ordem dos modelos
          prontos). Escolha um modelo ou uma foto para mostrar outra capa.
        </p>
      ) : null}

      {mode === "design" ? (
        models.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Este produto ainda não tem modelos. Crie um em “Modelos prontos” e
            volte aqui para escolher.
          </p>
        ) : (
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">
              {featured && saved === "design"
                ? `Na loja agora: “${featured.name}”. Toque em outro para trocar.`
                : "Toque no modelo que vai ser a imagem do produto na loja."}
            </p>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
              {shown.map((m) => {
                const on = saved === "design" && m.id === featuredDesignId;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      disabled={pending || !m.visible}
                      aria-pressed={on}
                      onClick={() =>
                        run(
                          () => setProductCoverDesign(productId, m.id),
                          "Imagem do produto atualizada!",
                        )
                      }
                      className={cn(
                        "relative flex w-full flex-col gap-1 rounded-xl p-1 text-left",
                        on
                          ? "ring-2 ring-primary"
                          : "ring-1 ring-foreground/10",
                        !m.visible && "opacity-50",
                      )}
                    >
                      {/* biome-ignore lint/performance/noImgElement: miniatura do armazenamento */}
                      <img
                        src={m.imageUrl}
                        alt=""
                        className="aspect-[3/4] w-full rounded-lg bg-muted object-cover"
                      />
                      <span className="line-clamp-1 px-0.5 text-xs">
                        {m.visible ? m.name : `${m.name} (fora da loja)`}
                      </span>
                      {on ? (
                        <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
                          <CheckIcon className="size-4" aria-hidden />
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            {shown.length < models.length ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="h-11 rounded-xl text-sm font-medium text-primary hover:bg-primary/5"
              >
                Ver todos os {models.length} modelos
              </button>
            ) : null}
          </div>
        )
      ) : null}

      {mode === "photo" ? (
        <ImageUpload
          target={{ kind: "productPhoto", productId }}
          maxSide={1200}
          previewUrl={photoUrl}
          label="Escolher foto"
          emptyHint="Uma foto do produto de verdade (ex.: o caderno pronto na mesa). Ela ocupa toda a imagem do produto na loja."
          onUploaded={async (key) => {
            const r = await setProductPhoto(productId, key);
            if (!r.ok) throw new Error(r.error);
            router.refresh();
          }}
          onRemove={async () => {
            await setProductPhoto(productId, null);
            setMode("auto");
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
