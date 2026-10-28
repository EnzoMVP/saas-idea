"use client";
// Controles da caixa de texto selecionada (texto em <input> HTML, fora do canvas — o teclado do celular
// não desloca o palco).

import {
  MIN_FONT_SIZE_MM,
  type TextAlign,
  type TextBox,
} from "@capaki/print-engine";
import { cn } from "cn";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Trash2,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { sliderNumber } from "./background-panel";
import { ColorSwatches, PLATE_COLORS, TEXT_COLORS } from "./color-swatches";
import type { FontOption } from "./contract";
import { FontPicker } from "./font-picker";
import {
  DEFAULT_PLATE,
  MAX_FONT_SIZE,
  MAX_TEXT_LENGTH,
  type TextBoxPatch,
} from "./state";

type Tab = "font" | "color" | "size" | "plate";

const TABS: { id: Tab; label: string }[] = [
  { id: "font", label: "Fonte" },
  { id: "color", label: "Cor" },
  { id: "size", label: "Tamanho" },
  { id: "plate", label: "Tarja" },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export function TextPanel({
  box,
  fonts,
  onPatch,
  onDelete,
  onDone,
  blocked,
  textOnly = false,
}: {
  box: TextBox;
  fonts: FontOption[];
  /** `key` agrupa mudanças seguidas no desfazer (ex.: digitação). */
  onPatch: (patch: TextBoxPatch, key?: string) => void;
  onDelete: () => void;
  onDone: () => void;
  /** A última tentativa de digitar foi recusada (não cabe). */
  blocked: boolean;
  /** Modelo pronto: só o texto (fonte, cor, tamanho e tarja são da vendedora). */
  textOnly?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("font");
  const plate = box.plate ?? { ...DEFAULT_PLATE, enabled: false };
  const setPlate = (p: Partial<typeof plate>, key?: string) =>
    onPatch({ plate: { ...plate, ...p } }, key);

  return (
    <div className="flex flex-col gap-3" data-testid="text-panel">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Texto"
          value={box.text}
          maxLength={MAX_TEXT_LENGTH}
          enterKeyHint="done"
          onChange={(e) => onPatch({ text: e.target.value }, `text:${box.id}`)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="h-11 text-base"
          aria-invalid={blocked || undefined}
        />
        {textOnly ? null : (
          <Button
            variant="destructive"
            size="icon-lg"
            className="size-11"
            onClick={onDelete}
            aria-label="Apagar texto"
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {blocked ? (
        <p className="-mt-1 text-xs text-amber-700" role="status">
          {textOnly
            ? "Não cabe mais texto aqui. Diminua o texto."
            : "Não cabe mais texto nesta caixa. Aumente a caixa pelas bolinhas ou diminua o texto."}
        </p>
      ) : null}

      {textOnly ? null : (
        <>
          <div
            role="tablist"
            aria-label="Opções do texto"
            className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "h-9 rounded-lg text-sm font-medium transition-colors",
                  tab === t.id
                    ? "bg-background shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="min-h-40">
            {tab === "font" ? (
              <FontPicker
                fonts={fonts}
                value={box.fontId}
                text={box.text}
                onChange={(fontId) => onPatch({ fontId })}
              />
            ) : null}
            {tab === "color" ? (
              <Field label="Cor do texto">
                <ColorSwatches
                  label="Cor do texto"
                  colors={TEXT_COLORS}
                  value={box.colorHex}
                  onChange={(colorHex) =>
                    onPatch({ colorHex }, `color:${box.id}`)
                  }
                />
              </Field>
            ) : null}
            {tab === "size" ? (
              <div className="flex flex-col gap-5">
                <Field label="Tamanho da letra">
                  <Slider
                    aria-label="Tamanho da letra"
                    value={box.fontSize}
                    min={MIN_FONT_SIZE_MM}
                    max={MAX_FONT_SIZE}
                    step={0.5}
                    onValueChange={(v) =>
                      onPatch({ fontSize: sliderNumber(v) }, `size:${box.id}`)
                    }
                    className="py-3"
                  />
                </Field>
                <Field label="Alinhamento">
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
                    {(
                      [
                        ["left", AlignLeft, "Esquerda"],
                        ["center", AlignCenter, "Centro"],
                        ["right", AlignRight, "Direita"],
                      ] as [TextAlign, typeof AlignLeft, string][]
                    ).map(([align, Icon, label]) => (
                      <button
                        key={align}
                        type="button"
                        aria-label={label}
                        aria-pressed={box.align === align}
                        onClick={() => onPatch({ align })}
                        className={cn(
                          "grid h-9 place-items-center rounded-lg transition-colors",
                          box.align === align
                            ? "bg-background shadow-sm"
                            : "text-muted-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
            ) : null}
            {tab === "plate" ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3 text-sm font-medium">
                  <span id="plate-switch-label">Fundo atrás do texto</span>
                  <Switch
                    aria-labelledby="plate-switch-label"
                    checked={plate.enabled}
                    onCheckedChange={(enabled) => setPlate({ enabled })}
                  />
                </div>
                {plate.enabled ? (
                  <>
                    <Field label="Cor da tarja">
                      <ColorSwatches
                        label="Cor da tarja"
                        colors={PLATE_COLORS}
                        value={plate.colorHex}
                        onChange={(colorHex) =>
                          setPlate({ colorHex }, `plate-color:${box.id}`)
                        }
                      />
                    </Field>
                    <Field label="Transparência">
                      <Slider
                        aria-label="Transparência da tarja"
                        value={Math.round(plate.opacity * 100)}
                        min={10}
                        max={100}
                        step={5}
                        onValueChange={(v) =>
                          setPlate(
                            { opacity: sliderNumber(v) / 100 },
                            `plate-op:${box.id}`,
                          )
                        }
                        className="py-3"
                      />
                    </Field>
                    <Field label="Cantos arredondados">
                      <Slider
                        aria-label="Cantos arredondados"
                        value={plate.radius}
                        min={0}
                        max={10}
                        step={0.5}
                        onValueChange={(v) =>
                          setPlate(
                            { radius: sliderNumber(v) },
                            `plate-radius:${box.id}`,
                          )
                        }
                        className="py-3"
                      />
                    </Field>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </>
      )}

      <Button onClick={onDone} size="lg" className="h-11 w-full">
        <Check /> Pronto
      </Button>
    </div>
  );
}
