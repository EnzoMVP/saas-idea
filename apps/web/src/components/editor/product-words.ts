// Palavras do tipo de produto para a interface da cliente ("Abrir caderno", "vai para trás da agenda").

/** Mesma lista de `products.kind` (cópia leve para não levar o schema ao navegador). */
export type ProductKind = "agenda" | "caderno" | "planner" | "outro";

export interface ProductWords {
  /** Botão do 3D com o produto fechado. */
  open: string;
  /** "da agenda", "do caderno"... */
  ofThe: string;
}

export function productWords(
  kind: ProductKind | null | undefined,
): ProductWords {
  switch (kind) {
    case "agenda":
      return { open: "Abrir agenda", ofThe: "da agenda" };
    case "caderno":
      return { open: "Abrir caderno", ofThe: "do caderno" };
    case "planner":
      return { open: "Abrir planner", ofThe: "do planner" };
    default:
      return { open: "Abrir", ofThe: "do produto" };
  }
}
