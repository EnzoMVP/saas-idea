// Formas de dados que a página do produto (servidor) passa para os editores (cliente).
import type { BackCover, PrintSpec } from "@capaki/print-engine";
import type { InteriorLayout } from "@/lib/interior-layouts";
import type { GroupKind, ProductKind } from "@/lib/panel/product-input";

export type { GroupKind };

export interface EditorProduct {
  id: string;
  name: string;
  kind: ProductKind;
  description: string | null;
  active: boolean;
  photoUrl: string | null;
  /** "Faça você mesmo": aceita o miolo / o envelope da própria cliente (§4.3). */
  acceptsCustomerInterior: boolean;
  acceptsCustomerEnvelope: boolean;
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
  /** Envelope estampado: arte (aparece no 3D). */
  patternUrl: string | null;
  interiorLayout: InteriorLayout | null;
  themeId: string | null;
}

/** Tema das capas (para dizer com qual tema um envelope combina). */
export interface EditorTheme {
  id: string;
  name: string;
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
