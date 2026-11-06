"use client";
// Ponto de entrada leve do 3D do produto para a loja e o painel: nada de three/R3F no pacote da página.
// O componente só baixa quando aparece na tela; a cena WebGL é outra carga sob demanda dentro dele.
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

export type { ProductPreview3DProps } from "./product-preview";
export { type EditorView, useMinWidth, ViewSwitch } from "./view-switch";

export const ProductPreview3D = dynamic(
  () => import("./product-preview").then((m) => m.ProductPreview3D),
  {
    ssr: false,
    loading: () => <Skeleton className="aspect-square w-full rounded-2xl" />,
  },
);
