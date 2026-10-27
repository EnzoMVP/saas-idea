// Formas de dados que a página do produto (servidor) passa para os editores (cliente).
import type { BackCover, PrintSpec } from "@capaki/print-engine";
import type { ProductKind } from "@/lib/panel/product-input";

export type GroupKind = "wire" | "back_cover" | "interior" | "info";

export interface EditorProduct {
  id: string;
  name: string;
  kind: ProductKind;
  description: string | null;
  active: boolean;
  photoUrl: string | null;
}

export interface EditorSize {
  id: string;
  label: string;
  presetKey: string | null;
  priceCents: number;
  printSpec: PrintSpec;
  isDefault: boolean;
}

export interface EditorOption {
  id: string;
  name: string;
  colorHex: string | null;
  backCover: BackCover | null;
  photoUrl: string | null;
  spreadUrl: string | null;
}

export interface EditorGroup {
  id: string;
  name: string;
  kind: GroupKind;
  defaultOptionId: string | null;
  options: EditorOption[];
}

/** Arte da biblioteca de contracapas (cover_arts.usage = back, pronta). */
export interface BackArt {
  id: string;
  fileName: string;
  thumbUrl: string | null;
}
