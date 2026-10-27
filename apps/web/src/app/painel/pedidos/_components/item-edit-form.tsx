"use client";

import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CoverEditor,
  type EditorWarning,
  type FontOption,
  type ImageRef,
  warningMessage,
} from "@/components/editor";
import { Button } from "@/components/ui/button";
import { saveItemEditAction } from "../actions";

/** Correção de um item com o mesmo editor da cliente (fonte, cor, posição, tarja, enquadramento). */
export function ItemEditForm({
  orderId,
  itemId,
  spec,
  design,
  fonts,
  images,
}: {
  orderId: string;
  itemId: string;
  spec: PrintSpec;
  design: CoverDesign;
  fonts: FontOption[];
  images: Record<string, ImageRef>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(design);
  const [warnings, setWarnings] = useState<EditorWarning[]>([]);
  const dirty = JSON.stringify(value) !== JSON.stringify(design);

  const save = () =>
    start(async () => {
      const res = await saveItemEditAction({ orderId, itemId, design: value });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.push(`/painel/pedidos/${orderId}`);
    });

  const boxText = (id: string) =>
    value.textBoxes.find((b) => b.id === id)?.text ?? "";

  return (
    <div className="flex flex-col gap-4">
      <CoverEditor
        spec={spec}
        value={value}
        onChange={setValue}
        fonts={fonts}
        images={images}
        mode="seller"
        onWarningsChange={setWarnings}
      />
      {warnings.length > 0 && (
        <ul className="grid gap-1 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          {warnings.map((w) => (
            <li key={`${w.kind}-${"textBoxId" in w ? w.textBoxId : ""}`}>
              {warningMessage(w, boxText)}
            </li>
          ))}
        </ul>
      )}
      <Button
        size="lg"
        className="h-11"
        disabled={pending || !dirty}
        onClick={save}
      >
        Salvar correção
      </Button>
      <p className="text-xs text-muted-foreground">
        Correções são grátis e ficam no histórico. Se o pedido já foi aprovado,
        o PDF é refeito.
      </p>
    </div>
  );
}
