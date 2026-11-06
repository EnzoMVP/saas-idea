"use client";

// Layout de texto de um modelo pronto (§6.6): o mesmo editor da cliente, sobre a capa de verdade.
// Só as caixas de texto são salvas; o fundo continua sendo a capa. Ao lado, o mesmo 3D da loja
// (components/preview3d/lazy), com as opções que a cliente vê primeiro.
import type { PrintSpec, TextBox } from "@capaki/print-engine";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDesignLayout } from "@/app/painel/capas/actions";
import {
  CoverEditor,
  type EditorWarning,
  type FontOption,
  type ImageRef,
  warningMessage,
} from "@/components/editor";
import {
  type EditorView,
  ProductPreview3D,
  useMinWidth,
  ViewSwitch,
} from "@/components/preview3d/lazy";
import { Button } from "@/components/ui/button";
import {
  type ArtBackground,
  artDesign,
  keepArtBackground,
  sameTextLayout,
} from "@/lib/catalog/design-layout";
import type { DesignLayoutData } from "@/lib/catalog/library";
import { backCoverFor, defaultOptionIds } from "@/lib/storefront/design";
import { cn } from "@/lib/utils";

export function DesignLayoutEditor({
  designId,
  spec,
  art,
  image,
  productLayout,
  ownLayout,
  fonts,
  preview,
}: {
  designId: string;
  spec: PrintSpec;
  art: ArtBackground;
  image: ImageRef;
  productLayout: TextBox[];
  /** null = o modelo usa o layout padrão do produto. */
  ownLayout: TextBox[] | null;
  fonts: FontOption[];
  /** Opções do produto e temas da capa: o 3D sai igual ao da loja. */
  preview: DesignLayoutData["preview"];
}) {
  const [custom, setCustom] = useState(ownLayout !== null);
  const [saved, setSaved] = useState<TextBox[]>(ownLayout ?? productLayout);
  const [design, setDesign] = useState(() => artDesign(art, saved));
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  const [pending, startTransition] = useTransition();
  const images = useMemo(() => ({ [art.artId]: image }), [art.artId, image]);
  // Ao lado do editor só com folga; antes disso, o mesmo alternador Editar × 3D da loja.
  const sideBySide = useMinWidth(1280);
  const [view, setView] = useState<EditorView>("edit");
  // A cliente abre o modelo com estas opções (mesma regra da loja).
  const optionIds = useMemo(
    () => defaultOptionIds(preview.groups, preview.themeIds),
    [preview.groups, preview.themeIds],
  );
  const previewDesign = useMemo(
    () => ({ ...design, backCover: backCoverFor(preview.groups, optionIds) }),
    [design, preview.groups, optionIds],
  );
  const previewImages = useMemo(
    () => ({ ...preview.images, ...images }),
    [preview.images, images],
  );
  const dirty = !sameTextLayout(design.textBoxes, saved);
  const bg = design.background;
  const adjustMoved =
    bg.kind === "art" &&
    JSON.stringify(bg.adjust ?? null) !== JSON.stringify(art.adjust ?? null);

  const persist = (textBoxes: TextBox[] | null) =>
    startTransition(async () => {
      const r = await saveDesignLayout({ designId, textBoxes });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      const next = textBoxes ?? productLayout;
      setSaved(next);
      setCustom(textBoxes !== null);
      setDesign(artDesign(art, next));
      toast.success(
        textBoxes
          ? "Textos salvos. Valem só para este modelo."
          : "Voltou ao layout padrão do produto.",
      );
    });

  const boxText = (id: string) =>
    design.textBoxes.find((b) => b.id === id)?.text ?? "";

  return (
    <div className="grid gap-4">
      <p
        className="rounded-2xl bg-muted px-3 py-2 text-sm text-muted-foreground"
        data-testid="design-layout-status"
      >
        {custom
          ? "Este modelo tem textos próprios. Mudanças no layout padrão do produto não valem para ele."
          : "Este modelo usa o layout padrão do produto. Ao salvar, ele passa a ter textos próprios."}
      </p>
      {!sideBySide && (
        <ViewSwitch
          view={view}
          onChange={setView}
          className="top-14 mb-0 md:top-0"
        />
      )}
      <div
        className={cn(
          sideBySide &&
            "grid grid-cols-[minmax(0,1fr)_400px] items-start gap-6",
        )}
      >
        <div className={cn(!sideBySide && view !== "edit" && "hidden")}>
          <CoverEditor
            spec={spec}
            value={design}
            onChange={(next) => setDesign(keepArtBackground(next, art))}
            fonts={fonts}
            images={images}
            mode="seller"
            onWarningsChange={setWarnings}
            productKind={preview.productKind}
          />
        </div>
        {(sideBySide || view === "3d") && (
          <div
            className={cn("grid gap-2", sideBySide && "sticky top-8")}
            data-testid="design-layout-3d"
          >
            <ProductPreview3D
              spec={spec}
              design={previewDesign}
              fonts={fonts}
              images={previewImages}
              groups={preview.groups}
              optionIds={optionIds}
              productKind={preview.productKind}
            />
            <p className="text-xs text-muted-foreground">
              É o mesmo 3D da loja, com as opções que a cliente vê primeiro
              (arame, miolo, envelope...).
            </p>
          </div>
        )}
      </div>
      {adjustMoved && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          Aqui o enquadramento da imagem serve só para conferir e não é salvo.
          Para mudar, use “Enquadramento” na página da capa.
        </p>
      )}
      {warnings.length > 0 && (
        <ul className="grid gap-1 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          {warnings.map((w) => (
            <li key={`${w.kind}-${"textBoxId" in w ? w.textBoxId : ""}`}>
              {warningMessage(w, boxText)}
            </li>
          ))}
        </ul>
      )}
      {/* No celular fica acima das abas do painel (h-16 + área segura). */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex flex-wrap justify-end gap-2 bg-background/95 py-3 backdrop-blur md:bottom-0">
        {custom && (
          <Button
            variant="ghost"
            className="h-11 sm:mr-auto"
            disabled={pending}
            onClick={() => {
              if (
                confirm(
                  "Voltar ao layout padrão do produto? Os textos próprios deste modelo serão descartados.",
                )
              )
                persist(null);
            }}
          >
            Voltar ao layout padrão do produto
          </Button>
        )}
        <Button
          variant="outline"
          className="h-11"
          disabled={!dirty || pending}
          onClick={() => setDesign(artDesign(art, saved))}
        >
          Desfazer
        </Button>
        <Button
          className="h-11 px-6"
          disabled={!dirty || pending}
          onClick={() => persist(design.textBoxes)}
        >
          Salvar textos
        </Button>
      </div>
    </div>
  );
}
