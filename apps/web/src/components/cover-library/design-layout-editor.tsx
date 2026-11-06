"use client";

// Layout de texto de um modelo pronto (§6.6): o mesmo editor da cliente, sobre a capa de verdade.
// Só as caixas de texto são salvas; o fundo continua sendo a capa.
import { type DesignRules, lockedTextIds } from "@capaki/domain";
import type { CoverDesign, PrintSpec, TextBox } from "@capaki/print-engine";
import { cn } from "cn";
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
import { Button } from "@/components/ui/button";
import {
  type ArtBackground,
  artDesign,
  keepArtBackground,
  sameTextLayout,
} from "@/lib/catalog/design-layout";

export function DesignLayoutEditor({
  designId,
  spec,
  art,
  image,
  productLayout,
  ownLayout,
  rules,
  fonts,
}: {
  designId: string;
  spec: PrintSpec;
  art: ArtBackground;
  image: ImageRef;
  productLayout: TextBox[];
  /** null = o modelo usa o layout padrão do produto. */
  ownLayout: TextBox[] | null;
  /** Herdado do produto: o que a cliente muda neste modelo (§6.6). */
  rules: DesignRules;
  fonts: FontOption[];
}) {
  const [custom, setCustom] = useState(ownLayout !== null);
  const [saved, setSaved] = useState<TextBox[]>(ownLayout ?? productLayout);
  const [design, setDesign] = useState(() => artDesign(art, saved));
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  const [pending, startTransition] = useTransition();
  const images = useMemo(() => ({ [art.artId]: image }), [art.artId, image]);
  // Textos fixos no produto: o modelo não destrava (só pode deixar mais caixas fixas).
  const lockControl = useMemo(
    () => ({
      inheritedIds: productLayout.filter((b) => b.locked).map((b) => b.id),
    }),
    [productLayout],
  );
  // "Ver como a cliente": o mesmo editor da loja, com as regras herdadas; nada daqui é salvo.
  const [view, setView] = useState<"edit" | "customer">("edit");
  const [preview, setPreview] = useState<CoverDesign | null>(null);
  const customerLocked = useMemo(
    () => [...lockedTextIds(design.textBoxes, productLayout)],
    [design.textBoxes, productLayout],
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
      <div
        role="tablist"
        aria-label="Modo do editor"
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:max-w-sm"
      >
        {(
          [
            ["edit", "Montar o modelo"],
            ["customer", "Ver como a cliente"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => {
              setPreview(id === "customer" ? design : null);
              setView(id);
            }}
            className={cn(
              "h-10 rounded-lg text-sm font-medium transition-colors",
              view === id
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            data-testid={`design-view-${id}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "customer" && preview ? (
        <>
          <p className="rounded-2xl bg-sky-50 px-3 py-2 text-sm text-sky-950">
            Assim a cliente personaliza este modelo na loja, com as regras do
            produto. Teste à vontade: nada daqui é salvo.
          </p>
          <CoverEditor
            spec={spec}
            value={preview}
            onChange={(next) => setPreview(keepArtBackground(next, art))}
            fonts={fonts}
            images={images}
            mode="customer"
            textOnly={rules.texts === "words"}
            lockedTextIds={customerLocked}
            allowBackgroundAdjust={rules.coverAdjust}
          />
        </>
      ) : (
        <CoverEditor
          spec={spec}
          value={design}
          onChange={(next) => setDesign(keepArtBackground(next, art))}
          fonts={fonts}
          images={images}
          mode="seller"
          lockControl={lockControl}
          onWarningsChange={setWarnings}
        />
      )}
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
