import type { ProductKind } from "@/components/editor/product-words";
// Tipos de visualização da loja pública (serializáveis: atravessam servidor → cliente e vão ao localStorage).

import type { OptionGroupKind, WireSpec } from "@capaki/db/schema";
import type { DesignRules } from "@capaki/domain";
import type {
  BackCover,
  BackgroundAdjust,
  PrintSpec,
  TextBox,
} from "@capaki/print-engine";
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
  /** Loja de demonstração da Capricha (§4.8): sem pedido real. */
  demo: boolean;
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
  /** Foto real do produto enviada pela vendedora: ocupa toda a imagem do card (sem moldura de capa). */
  isPhoto?: boolean;
  /** Mini 3D do modelo escolhido (ou do primeiro visível) quando não há foto do produto. */
  mockup?: DesignMockupView;
}

/** Tudo para desenhar o mini 3D de um modelo pronto: capa com os textos e o arame escolhido. */
export interface DesignMockupView {
  /** Gabarito do tamanho padrão (o layout do modelo é desenhado nele). */
  spec: PrintSpec;
  artId: string;
  image: ImageRef;
  adjust?: BackgroundAdjust;
  textBoxes: TextBox[];
  wireHex: string | null;
  wire: WireSpec | null;
  /** Elástico do modelo (faixa na capa fechada); null = sem elástico. */
  elasticHex?: string | null;
  /** Fita de marcação do modelo (sai por baixo do miolo); null = sem fita. */
  bookmarkHex?: string | null;
}

export interface DesignCardView {
  id: string;
  imageUrl: string;
  name: string;
  mockup?: DesignMockupView;
  /** Busca na loja inteira: o modelo é de outro produto (link, proporção e nome próprios). */
  href?: string;
  aspect?: number;
  productName?: string;
}

/** Tema com modelos do produto: miniatura (primeiro modelo) e quantos modelos tem. */
export interface ThemeTileView {
  id: string;
  name: string;
  count: number;
  thumbUrl: string | null;
}

/** Resumo do que a cliente escolhe no produto ("4 cores de arame", "3 elásticos"...). */
export interface MaterialSummaryView {
  kind: OptionGroupKind;
  label: string;
}

/** Capa da loja que a cliente pode escolher no "faça você mesmo". */
export interface CoverChoiceView {
  artId: string;
  name: string;
  thumbUrl: string;
  /** Versão web da arte (o editor e o 3D desenham com ela). */
  image: ImageRef;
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
  product: { id: string; name: string; kind: ProductKind };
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
    /** O que a cliente muda, herdado do produto (§6.6). */
    rules: DesignRules;
    /** Textos fixos (do produto e do modelo): a cliente não mexe. */
    lockedTextIds: string[];
    /** Opções que a vendedora escolheu para o modelo (arame...): vêm marcadas. */
    optionDefaults: Record<string, string>;
  } | null;
  /** "Faça você mesmo" aberto a partir de uma categoria: as capas dela primeiro. */
  diyTheme: { id: string; name: string } | null;
  /** Texto padrão do produto (usado no "faça você mesmo"). */
  productTextLayout: TextBox[];
  images: Record<string, ImageRef>;
  fonts: FontOption[];
}

/** O que a tela precisa para mostrar um item no carrinho sem ir ao servidor. */
export interface CartEntryDisplay {
  productName: string;
  sizeLabel: string;
  unitPriceCents: number;
  spec: PrintSpec;
  images: Record<string, ImageRef>;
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
