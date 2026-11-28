// Contrato do motor de impressão. Todas as medidas em milímetros (mm).
// Origem (0,0) no canto superior esquerdo da printBox da peça; x cresce para a direita, y para baixo.
// Ver docs/ESPECIFICACAO.md §3.

export type Mm = number;

export type CoverType = "flexible" | "hard_flush" | "hard_wrap";
export type BindingSide = "left" | "top";
export type SheetSize = "A4" | "A3";
export type PieceSide = "front" | "back";

export interface PrintSpec {
  trimWidth: Mm;
  trimHeight: Mm;
  coverType: CoverType;
  /** Sangria, usada por `flexible` e `hard_flush`. */
  bleed: Mm;
  /** Dobra em volta do papelão, usada por `hard_wrap` no lugar da sangria. */
  wrap: Mm;
  safetyMargin: Mm;
  bindingSide: BindingSide;
  bindingZone: Mm;
  sheet: SheetSize;
  /** Margem não imprimível da impressora em cada borda da folha. */
  printerMargin: Mm;
  /** Espessura do miolo, só para o 3D. */
  blockThickness: Mm;
}

export interface Rect {
  x: Mm;
  y: Mm;
  width: Mm;
  height: Mm;
}

export interface Size {
  width: number;
  height: number;
}

export interface PieceGeometry {
  side: PieceSide;
  /** Excesso aplicado em cada lado (sangria ou dobra). */
  excess: Mm;
  /** Área total impressa: sempre { x: 0, y: 0, ... }. */
  printBox: Rect;
  /** Linha de corte. */
  trimBox: Rect;
  /** Onde texto pode existir (margem de segurança + área do arame). */
  safeBox: Rect;
  /** Faixa do arame dentro da trimBox (já espelhada na contracapa). */
  bindingBox: Rect;
}

/** Ajuste manual do enquadramento da imagem de fundo. zoom >= 1 relativo ao cover-fit. */
export interface BackgroundAdjust {
  zoom: number;
  /** Deslocamento do centro da imagem em mm, relativo ao centro da printBox. */
  offsetX: Mm;
  offsetY: Mm;
}

export type Background =
  | { kind: "art"; artId: string; pixelSize: Size; adjust?: BackgroundAdjust }
  | {
      kind: "upload";
      uploadId: string;
      pixelSize: Size;
      adjust?: BackgroundAdjust;
    }
  | { kind: "solid"; colorHex: string };

export interface TextPlate {
  enabled: boolean;
  colorHex: string;
  /** 0..1 */
  opacity: number;
  radius: Mm;
  padding: Mm;
}

export type TextAlign = "left" | "center" | "right";

export type GradientDirection = "horizontal" | "vertical" | "diagonal";

/**
 * Degradê do texto: de `TextBox.colorHex` até `toHex`, ao longo da linha desenhada (`textRect` do layout).
 * horizontal = esquerda → direita; vertical = topo → base; diagonal = canto superior esquerdo → inferior direito.
 */
export interface TextGradient {
  toHex: string;
  direction: GradientDirection;
}

export const GRADIENT_DIRECTIONS: readonly GradientDirection[] = [
  "horizontal",
  "vertical",
  "diagonal",
];

/** Uma caixa de texto de uma linha. Posição = canto superior esquerdo da caixa, em mm na printBox. */
export interface TextBox {
  id: string;
  text: string;
  fontId: string;
  /** Cor do texto; com `gradient`, é a cor inicial do degradê. */
  colorHex: string;
  /** Sem degradê = cor sólida. */
  gradient?: TextGradient;
  /** Tamanho desejado; o layout pode reduzir para caber (auto-shrink). */
  fontSize: Mm;
  x: Mm;
  y: Mm;
  /** Largura da caixa; a altura deriva da fonte. */
  width: Mm;
  align: TextAlign;
  plate?: TextPlate;
  /**
   * Só em layouts de modelo pronto (produto/modelo): texto fixo da vendedora, a cliente não troca nem
   * mexe. Não vai para o pedido nem afeta o desenho.
   */
  locked?: boolean;
}

export const MAX_TEXT_BOXES = 5;
/** Abaixo disso o texto não encolhe mais e o editor avisa. ~8 pt. */
export const MIN_FONT_SIZE_MM: Mm = 2.8;
/** Abaixo disso a impressão fica visivelmente borrada: avisa. 150 a 300 imprime bem na mão (300 = ideal). */
export const LOW_DPI_THRESHOLD = 150;
export const OUTPUT_DPI = 300;

export type BackCover =
  | { kind: "same_as_front" }
  | { kind: "art"; artId: string; pixelSize: Size; adjust?: BackgroundAdjust }
  | { kind: "solid"; colorHex: string };

/** Tudo que define visualmente um produto personalizado (frente + contracapa). */
export interface CoverDesign {
  background: Background;
  textBoxes: TextBox[];
  backCover: BackCover;
}

/** Uma peça a ser posicionada numa folha. */
export interface ImposePiece {
  id: string;
  width: Mm;
  height: Mm;
}

export interface Placement {
  pieceId: string;
  /** Posição da printBox na folha. */
  x: Mm;
  y: Mm;
  rotated: boolean;
}

export interface SheetLayout {
  sheet: SheetSize;
  placements: Placement[];
}

export interface CropMarkStyle {
  offset: Mm;
  length: Mm;
  strokeWidth: Mm;
}

export const DEFAULT_CROP_MARKS: CropMarkStyle = {
  offset: 3,
  length: 5,
  strokeWidth: 0.1,
};
