"use client";
// O 3D do produto, igual para a cliente (loja) e para a vendedora (painel): mesma moldura, mesma cena,
// mesmas props. Não importe direto em páginas; use `ProductPreview3D` de "./lazy" (carga sob demanda).
import { cn } from "@/lib/utils";
import { Preview3D } from "./preview3d";
import {
  type ProductPreview3DInput,
  productPreview3DProps,
} from "./product-preview-props";

export type ProductPreview3DProps = ProductPreview3DInput & {
  className?: string;
};

export function ProductPreview3D({
  className,
  ...input
}: ProductPreview3DProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl bg-gradient-to-b from-background to-muted ring-1 ring-foreground/5",
        className,
      )}
      data-testid="product-preview3d"
    >
      <Preview3D
        {...productPreview3DProps(input)}
        className="aspect-square w-full"
      />
    </div>
  );
}
