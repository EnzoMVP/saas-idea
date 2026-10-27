"use client";

import type { CoverDesign } from "@capaki/print-engine";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveItemEditAction } from "../actions";

/**
 * Correção rápida dos textos de um item.
 * TODO(editor): substituir por <CoverEditor mode="seller" /> de "@/components/editor" quando o
 * módulo do editor entrar (mesmas ferramentas da cliente: fonte, cor, posição, tarja, fundo).
 * O salvamento já aceita o CoverDesign completo (saveItemEditAction).
 */
export function ItemEditForm({
  orderId,
  itemId,
  design,
}: {
  orderId: string;
  itemId: string;
  design: CoverDesign;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [texts, setTexts] = useState(() =>
    Object.fromEntries(design.textBoxes.map((t) => [t.id, t.text])),
  );

  const save = () =>
    start(async () => {
      const next: CoverDesign = {
        ...design,
        textBoxes: design.textBoxes.map((t) => ({
          ...t,
          text: texts[t.id] ?? t.text,
        })),
      };
      const res = await saveItemEditAction({ orderId, itemId, design: next });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.push(`/painel/pedidos/${orderId}`);
    });

  if (design.textBoxes.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Esta capa não tem textos. A edição completa (fundo, enquadramento,
        fontes) chega com o editor de capas.
      </p>
    );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {design.textBoxes.map((t, i) => (
        <div key={t.id} className="flex flex-col gap-1.5">
          <Label htmlFor={`text-${t.id}`}>Texto {i + 1}</Label>
          <Input
            id={`text-${t.id}`}
            value={texts[t.id] ?? ""}
            maxLength={80}
            onChange={(e) =>
              setTexts((s) => ({ ...s, [t.id]: e.target.value }))
            }
            className="h-11 text-base"
          />
        </div>
      ))}
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        Salvar correção
      </Button>
      <p className="text-xs text-muted-foreground">
        Correções são grátis e ficam no histórico. Se o pedido já foi aprovado,
        o PDF é refeito.
      </p>
    </form>
  );
}
