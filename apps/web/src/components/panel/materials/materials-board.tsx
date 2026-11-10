"use client";
// "Meus materiais": uma seção por tipo (tamanhos, capas, arames...), cada uma com o seu botão "Adicionar".
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INTERIOR_LAYOUT_LABELS } from "@/lib/interior-layouts";
import {
  COVER_TYPE_HINTS,
  formatSizeCm,
  formatWire,
  isColoredKind,
  MATERIAL_SECTIONS,
  type Material,
  type MaterialKind,
} from "@/lib/panel/materials";
import { Swatch } from "./color-picker";
import { AddMaterialDialog, EditMaterialDialog } from "./material-dialog";
import type { Theme } from "./media-fields";

function detail(material: Material, themes: Theme[]): string | null {
  if (material.kind === "interior")
    return [
      material.interiorLayout
        ? INTERIOR_LAYOUT_LABELS[material.interiorLayout]
        : "Sem categoria",
      material.imageKey ? null : "sem imagem (3D pautado)",
    ]
      .filter(Boolean)
      .join(" · ");
  if (material.kind === "envelope" && material.imageKey) {
    const theme = themes.find((t) => t.id === material.themeId);
    return `Estampado · ${theme ? `tema ${theme.name}` : "todos os temas"}`;
  }
  if (material.size) return formatSizeCm(material.size);
  if (material.wire)
    return `${formatWire(material.wire)} · ${material.colors.length} ${material.colors.length === 1 ? "cor" : "cores"}`;
  if (material.coverType) return COVER_TYPE_HINTS[material.coverType];
  if (isColoredKind(material.kind))
    return `${material.colors.length} ${material.colors.length === 1 ? "cor" : "cores"}`;
  return null;
}

export function MaterialsBoard({
  materials,
  themes,
  products,
}: {
  materials: Material[];
  themes: Theme[];
  /** Produtos da loja: material novo pergunta em quais deles entra. */
  products: { id: string; name: string }[];
}) {
  const [adding, setAdding] = useState<MaterialKind | null>(null);
  const [editing, setEditing] = useState<Material | null>(null);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
      {MATERIAL_SECTIONS.map((section) => {
        const items = materials.filter((m) => m.kind === section.kind);
        return (
          <section
            key={section.kind}
            aria-labelledby={`materiais-${section.kind}`}
            className="min-w-0 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 sm:p-5"
          >
            <h2
              id={`materiais-${section.kind}`}
              className="text-lg font-semibold"
            >
              {section.title}
            </h2>
            <p className="mb-3 text-sm text-muted-foreground">
              {section.description}
            </p>
            {items.length > 0 ? (
              <ul className="mb-3 grid grid-cols-1 gap-2">
                {items.map((material) => {
                  const info = detail(material, themes);
                  return (
                    <li key={material.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setEditing(material)}
                        className="flex min-h-12 w-full items-center gap-3 rounded-2xl border bg-background px-3 py-2 text-left transition hover:border-primary/50"
                      >
                        {material.imageUrl ? (
                          // biome-ignore lint/performance/noImgElement: miniatura servida por /m (cache longo)
                          <img
                            src={material.imageUrl}
                            alt=""
                            className="size-12 shrink-0 rounded-lg object-cover ring-1 ring-foreground/10"
                          />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {material.name}
                          </span>
                          {info ? (
                            <span className="block truncate text-xs text-muted-foreground">
                              {info}
                            </span>
                          ) : null}
                          {material.colors.length > 0 ? (
                            <span
                              className="mt-1.5 flex flex-wrap gap-1"
                              title={material.colors
                                .map((c) => c.name)
                                .join(", ")}
                            >
                              {material.colors.map((c) => (
                                <Swatch
                                  key={c.name}
                                  hex={c.hex}
                                  className="size-4"
                                />
                              ))}
                            </span>
                          ) : null}
                        </span>
                        <PencilIcon
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-label="Editar"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <Button
              variant="outline"
              className="h-11 w-full rounded-xl border-dashed font-semibold"
              data-tour={`material-add-${section.kind}`}
              onClick={() => setAdding(section.kind)}
            >
              <PlusIcon />
              {section.addLabel}
            </Button>
          </section>
        );
      })}

      {MATERIAL_SECTIONS.map((section) => (
        <AddMaterialDialog
          key={section.kind}
          kind={section.kind}
          existing={materials.filter((m) => m.kind === section.kind)}
          themes={themes}
          products={products}
          open={adding === section.kind}
          onOpenChange={(open) => setAdding(open ? section.kind : null)}
        />
      ))}
      {editing ? (
        <EditMaterialDialog
          key={editing.id}
          material={editing}
          themes={themes}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}
