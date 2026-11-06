import type { ProductKind } from "@/components/editor/product-words";
// Tipos de visualização da loja pública (serializáveis: atravessam servidor → cliente e vão ao localStorage).

import type { OptionGroupKind, WireSpec } from "@capaki/db/schema";
import type { BackCover, PrintSpec, TextBox } from "@capaki/print-engine";
import type { InteriorLayout } from "@/lib/interior-layouts";
import type { FontOption, ImageRef } from "../../components/editor/contract";
import type { CartItem } from "../orders/contract";

export interface PublicStore {
  id: string;
  slug: string;
  name: string;
  /** Só dígitos, com DDI. */
  whatsapp: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
}

export interface ProductCardView {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** largura / altura da peça no tamanho padrão (para a proporção da miniatura). */
  aspect: number;
  minPriceCents: number | null;
  sizesCount: number;
}

export interface DesignCardView {
  id: string;
  imageUrl: string;
  name: string;
}

export interface SizeView {
  id: string;
  label: string;
  priceCents: number;
  spec: PrintSpec;
  isDefault: boolean;
}

export interface OptionView {
  id: string;
  name: string;
  photoUrl: string | null;
  colorHex: string | null;
  /** Grupo `wire`: desenho do arame no 3D. */
  wire: WireSpec | null;
  backCover: BackCover | null;
  /** Miolo: imagem do miolo aberto (3D). */
  spreadImageUrl: string | null;
  /** Miolo: categoria (1 dia por página...). */
  interiorLayout: InteriorLayout | null;
  /** Envelope estampado: arte da frente do bolso (3D). */
  patternImageUrl: string | null;
  /** Envelope: tema das capas com que combina (null = todos). */
  themeId: string | null;
}

export interface OptionGroupView {
  id: string;
  name: string;
  kind: OptionGroupKind;
  defaultOptionId: string | null;
  options: OptionView[];
}

export interface CustomizeData {
  product: {
    id: string;
    name: string;
    kind: ProductKind;
    /** No "faça você mesmo", a cliente pode mandar o próprio miolo / envelope (§4.3). */
    acceptsCustomerInterior: boolean;
    acceptsCustomerEnvelope: boolean;
  };
  sizes: SizeView[];
  /** Tamanho em que o layout de texto foi desenhado (o padrão do produto). */
  layoutSizeId: string;
  groups: OptionGroupView[];
  /** Modelo pronto escolhido (null = "faça você mesmo"). */
  design: {
    id: string;
    name: string;
    artId: string;
    /** Temas da capa (o envelope do mesmo tema vem marcado). */
    themeIds: string[];
    textLayout: TextBox[];
    adjustBySize: Record<
      string,
      { zoom: number; offsetX: number; offsetY: number }
    >;
  } | null;
  /** Texto padrão do produto (usado no "faça você mesmo"). */
  productTextLayout: TextBox[];
  images: Record<string, ImageRef>;
  fonts: FontOption[];
}

/** Miolo ou envelope enviado pela cliente ("faça você mesmo"). */
export interface CustomerFileView {
  uploadId: string;
  kind: "interior" | "envelope";
  fileName: string;
  contentType: string;
  /** Versão web (envelope em imagem: aparece no 3D e mede o DPI). Null para PDF. */
  image: ImageRef | null;
}

/** O que a tela precisa para mostrar um item no carrinho sem ir ao servidor. */
export interface CartEntryDisplay {
  productName: string;
  sizeLabel: string;
  unitPriceCents: number;
  spec: PrintSpec;
  images: Record<string, ImageRef>;
  /** Miolo/envelope da cliente escolhidos neste item (para voltar a editar). */
  files?: Record<string, CustomerFileView>;
  options: {
    groupName: string;
    optionName: string;
    colorHex?: string | null;
  }[];
  designName?: string;
  /** Item não existe mais na loja (produto/tamanho/opção removidos). */
  unavailable?: boolean;
}

export interface CartEntry {
  item: CartItem;
  display: CartEntryDisplay;
  addedAt: number;
}

export interface CartState {
  version: 1;
  entries: CartEntry[];
}
