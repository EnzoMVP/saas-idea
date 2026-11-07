// Entrada única do 3D de um produto: capa + opções escolhidas → props da prévia 3D.
// A loja (cliente personalizando) e o painel (vendedora montando o modelo pronto) passam por aqui,
// então a mesma capa e as mesmas opções dão exatamente o mesmo 3D nos dois lados. Puro e testável.
import type { CoverDesign, PrintSpec } from "@capaki/print-engine";
import {
  accessoriesFor,
  insideLayersFor,
  spreadImageFor,
  wireColorFor,
  wireSpecFor,
} from "../../lib/storefront/design";
import type { OptionGroupView } from "../../lib/storefront/types";
import type { FontOption, ImageRef, Preview3DProps } from "../editor/contract";
import type { ProductKind } from "../editor/product-words";

export interface ProductPreview3DInput {
  spec: PrintSpec;
  /** Capa como a cliente vê (a contracapa vem de `design.backCover`). */
  design: CoverDesign;
  fonts: FontOption[];
  images: Record<string, ImageRef>;
  /** Grupos de opções do produto (os mesmos da loja). */
  groups: readonly OptionGroupView[];
  /** groupId → optionId escolhido. */
  optionIds: Record<string, string>;
  productKind: ProductKind;
}

export function productPreview3DProps(
  i: ProductPreview3DInput,
): Preview3DProps {
  return {
    spec: i.spec,
    design: i.design,
    fonts: i.fonts,
    images: i.images,
    backCover: i.design.backCover,
    wireColorHex: wireColorFor(i.groups, i.optionIds),
    wire: wireSpecFor(i.groups, i.optionIds),
    accessories: accessoriesFor(i.groups, i.optionIds),
    spreadImageUrl: spreadImageFor(i.groups, i.optionIds),
    insideLayers: insideLayersFor(i.groups, i.optionIds),
    productKind: i.productKind,
  };
}
