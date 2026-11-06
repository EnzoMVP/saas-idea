"use client";

import type { CoverDesign, PrintSpec, TextBox } from "@capaki/print-engine";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDefaultLayout } from "@/app/painel/produtos/actions";
import {
  CoverEditor,
  type EditorWarning,
  type FontOption,
  warningMessage,
} from "@/components/editor";
import { Button } from "@/components/ui/button";

/** No produto nada vem herdado: a vendedora decide aqui quais textos são fixos. */
const NO_INHERITED_LOCKS = { inheritedIds: [] } as const;

/** Fundo neutro: aqui só importa onde o texto fica, a capa muda em cada modelo. */
const NEUTRAL_BACKGROUND = { kind: "solid", colorHex: "#f3e8ea" } as const;

export function LayoutEditor({
  productId,
  spec,
  initial,
  fonts,
}: {
  productId: string;
  spec: PrintSpec;
  initial: TextBox[];
  fonts: FontOption[];
}) {
  const [design, setDesign] = useState<CoverDesign>({
    background: NEUTRAL_BACKGROUND,
    textBoxes: initial,
    backCover: { kind: "same_as_front" },
  });
  const [saved, setSaved] = useState(initial);
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(design.textBoxes) !== JSON.stringify(saved);

  const save = () =>
    startTransition(async () => {
      const r = await saveDefaultLayout(productId, design.textBoxes);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setSaved(design.textBoxes);
      toast.success("Layout salvo. Vale para todas as capas deste produto.");
    });

  const boxText = (id: string) =>
    design.textBoxes.find((b) => b.id === id)?.text ?? "";

  return (
    <div className="grid gap-4" data-tour="layout-editor">
      <CoverEditor
        spec={spec}
        value={design}
        onChange={(next) =>
          // O fundo fica fixo: só as caixas de texto fazem parte do layout padrão.
          setDesign({ ...next, background: NEUTRAL_BACKGROUND })
        }
        fonts={fonts}
        images={{}}
        mode="seller"
        lockControl={NO_INHERITED_LOCKS}
        onWarningsChange={setWarnings}
      />
      {warnings.length > 0 && (
        <ul className="grid gap-1 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          {warnings.map((w) => (
            <li key={`${w.kind}-${"textBoxId" in w ? w.textBoxId : ""}`}>
              {warningMessage(w, boxText)}
            </li>
          ))}
        </ul>
      )}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex justify-end gap-2 bg-background/95 py-3 backdrop-blur md:bottom-0">
        <Button
          variant="outline"
          className="h-11"
          disabled={!dirty || pending}
          onClick={() => setDesign({ ...design, textBoxes: saved })}
        >
          Desfazer
        </Button>
        <Button
          className="h-11 px-6"
          disabled={!dirty || pending}
          onClick={save}
        >
          Salvar layout
        </Button>
      </div>
    </div>
  );
}
