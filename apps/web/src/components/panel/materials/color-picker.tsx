"use client";
// Escolha de cores de um material: as cores mais comuns já aparecem para tocar; "Outra cor" inclui qualquer uma.
import { cn } from "cn";
import { CheckIcon, PlusIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";
import { touchInput } from "@/components/panel/form";
import { ColorInput } from "@/components/panel/products/color-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MaterialColor } from "@/lib/panel/materials";

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export function Swatch({
  hex,
  className,
}: {
  hex: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-5 shrink-0 rounded-full border border-foreground/15",
        className,
      )}
      style={{ backgroundColor: hex }}
    />
  );
}

export function ColorPicker({
  common,
  value,
  onChange,
}: {
  common: MaterialColor[];
  value: MaterialColor[];
  onChange: (colors: MaterialColor[]) => void;
}) {
  const nameId = useId();
  const [customHex, setCustomHex] = useState("#e8a0b4");
  const [customName, setCustomName] = useState("");
  const custom = value.filter((c) => !common.some((k) => same(k.name, c.name)));
  const isOn = (color: MaterialColor) =>
    value.some((c) => same(c.name, color.name));

  function toggle(color: MaterialColor) {
    onChange(
      isOn(color)
        ? value.filter((c) => !same(c.name, color.name))
        : [...value, color],
    );
  }

  function addCustom() {
    const name = customName.trim();
    if (!name || value.some((c) => same(c.name, name))) return;
    onChange([
      ...value,
      { name, hex: /^#[0-9a-f]{6}$/i.test(customHex) ? customHex : "#cccccc" },
    ]);
    setCustomName("");
  }

  return (
    <div className="grid gap-4">
      <div>
        <p className="mb-2 text-sm font-semibold">
          Toque nas cores que você tem
        </p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[...common, ...custom].map((color) => {
            const on = isOn(color);
            const isCustom = custom.includes(color);
            return (
              <li key={color.name}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(color)}
                  className={cn(
                    "flex h-11 w-full items-center gap-2 rounded-xl border bg-background px-2.5 text-left text-sm transition hover:border-primary/50",
                    on && "border-primary bg-primary/5 ring-2 ring-primary/30",
                  )}
                >
                  <Swatch hex={color.hex} className="size-6" />
                  <span className="min-w-0 flex-1 truncate">{color.name}</span>
                  {on ? (
                    isCustom ? (
                      <XIcon className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <CheckIcon className="size-4 shrink-0 text-primary" />
                    )
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="grid gap-2 rounded-2xl bg-muted/50 p-3">
        <label htmlFor={nameId} className="text-sm font-semibold">
          Outra cor
        </label>
        <div className="flex items-center gap-2">
          <ColorInput
            value={customHex}
            onChange={setCustomHex}
            label="Cor"
            showHex={false}
          />
          <Input
            id={nameId}
            value={customName}
            maxLength={30}
            placeholder="Nome da cor"
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
            className={cn(touchInput, "min-w-0 flex-1")}
          />
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            className="size-11 shrink-0 rounded-xl"
            onClick={addCustom}
            disabled={!customName.trim()}
            aria-label="Incluir cor"
          >
            <PlusIcon />
          </Button>
        </div>
      </div>
    </div>
  );
}
