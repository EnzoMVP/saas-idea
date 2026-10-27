"use client";
// Tipo + nome (+ descrição opcional) de um produto.
import { cn } from "cn";
import {
  BookIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  ShapesIcon,
} from "lucide-react";
import { useId } from "react";
import { Field, TextField } from "@/components/panel/form";
import { Textarea } from "@/components/ui/textarea";
import {
  PRODUCT_KIND_LABELS,
  PRODUCT_KINDS,
  type ProductKind,
} from "@/lib/panel/product-input";

const KIND_ICONS = {
  agenda: CalendarDaysIcon,
  caderno: BookIcon,
  planner: BookOpenIcon,
  outro: ShapesIcon,
} satisfies Record<ProductKind, unknown>;

/** Nome sugerido quando a vendedora escolhe o tipo. */
export function suggestedProductName(kind: ProductKind): string {
  const year = new Date().getFullYear() + (new Date().getMonth() >= 8 ? 1 : 0);
  return {
    agenda: `Agenda ${year}`,
    caderno: "Caderno",
    planner: "Planner",
    outro: "",
  }[kind];
}

export interface ProductDetailsDraft {
  name: string;
  kind: ProductKind;
  description: string;
}

export function ProductDetailsFields({
  value,
  onChange,
  showDescription = false,
}: {
  value: ProductDetailsDraft;
  onChange: (next: ProductDetailsDraft) => void;
  showDescription?: boolean;
}) {
  const descId = useId();
  const suggestedNames = PRODUCT_KINDS.map(suggestedProductName);
  return (
    <div className="grid gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">
          O que você vende?
        </legend>
        <div className="grid grid-cols-4 gap-2">
          {PRODUCT_KINDS.map((kind) => {
            const Icon = KIND_ICONS[kind];
            const selected = value.kind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onChange({
                    ...value,
                    kind,
                    name:
                      !value.name || suggestedNames.includes(value.name)
                        ? suggestedProductName(kind)
                        : value.name,
                  })
                }
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border bg-background px-1 py-3 text-xs font-semibold transition hover:border-primary/50",
                  selected &&
                    "border-primary bg-primary/5 text-primary ring-2 ring-primary/30",
                )}
              >
                <Icon className="size-5" />
                {PRODUCT_KIND_LABELS[kind]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <TextField
        label="Nome do produto"
        value={value.name}
        maxLength={80}
        placeholder="Agenda 2027"
        onChange={(e) => onChange({ ...value, name: e.target.value })}
        required
      />
      {showDescription ? (
        <Field
          label="Descrição (opcional)"
          htmlFor={descId}
          hint="Ex.: 160 folhas, papel 90g, elástico e bolso."
        >
          <Textarea
            id={descId}
            value={value.description}
            maxLength={500}
            rows={3}
            onChange={(e) =>
              onChange({ ...value, description: e.target.value })
            }
            className="rounded-xl text-base md:text-base"
          />
        </Field>
      ) : null}
    </div>
  );
}
