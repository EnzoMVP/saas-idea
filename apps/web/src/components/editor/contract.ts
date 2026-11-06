// Contrato do editor de capa e da prévia 3D (dono: módulo "editor, 3D e fontes").
// Consumidores: loja pública (cliente), painel (layout padrão do produto, ajuste de modelo, correção de pedido), landing (demo).
//
// Exportações esperadas:
//   import { CoverEditor, CoverPreview2D } from "@/components/editor";
//   import { Preview3D } from "@/components/preview3d";   // client-only, carregar com next/dynamic({ ssr: false })

import type { WireSpec } from "@capaki/db/schema";
import type {
  BackCover,
  CoverDesign,
  PrintSpec,
  Size,
} from "@capaki/print-engine";
import type { ProductKind } from "./product-words";

/** Fonte disponível no editor. `id` é o valor gravado em TextBox.fontId. */
export interface FontOption {
  /** "platform:<slug>" para fontes da plataforma; uuid para fontes da loja. */
  id: string;
  family: string;
  category: string | null;
  /** URL do arquivo da fonte (.ttf/.otf/.woff2) servido pelo app. */
  url: string;
  /**
   * Fonte oculta/removida pela vendedora mas usada pelo design (pedido antigo, modelo):
   * o editor desenha com ela, porém não a oferece no seletor.
   */
  hidden?: boolean;
}

/** Como mostrar a imagem de fundo no navegador (sempre a versão web, nunca o original). */
export interface ImageRef {
  url: string;
  /** Tamanho em pixels do ORIGINAL (para DPI e enquadramento). */
  pixelSize: Size;
}

export interface CoverEditorProps {
  spec: PrintSpec;
  value: CoverDesign;
  onChange: (next: CoverDesign) => void;
  fonts: FontOption[];
  /** Imagens referenciadas pelo design: key = artId ou uploadId. */
  images: Record<string, ImageRef>;
  /**
   * "customer": loja pública (cliente).
   * "seller": painel (layout padrão / ajuste de modelo / correção de pedido) — mesmas ferramentas.
   */
  mode: "customer" | "seller";
  /**
   * Modelo pronto na loja cujo produto deixa "só trocar as palavras" (§6.6): a cliente só troca o
   * texto das caixas da vendedora (sem adicionar, apagar, mover, mudar fonte/cor/tamanho).
   */
  textOnly?: boolean;
  /**
   * Modelo pronto na loja: caixas fixas da vendedora (regra do produto/modelo, §6.6). A cliente vê,
   * mas não troca o texto, não move nem apaga.
   */
  lockedTextIds?: readonly string[];
  /** Ajustar o enquadramento da capa (zoom/posição). Padrão: sim. */
  allowBackgroundAdjust?: boolean;
  /**
   * Painel (layout do produto ou do modelo): mostra em cada caixa "A cliente pode trocar este texto"
   * (grava `TextBox.locked`). `inheritedIds` = caixas fixas no produto, que o modelo não destrava.
   */
  lockControl?: { inheritedIds: readonly string[] };
  /** "Faça você mesmo": permite enviar a própria imagem como fundo. */
  allowBackgroundUpload?: boolean;
  /** Recebe o arquivo escolhido e devolve a referência após o upload/processamento. */
  onUploadBackground?: (
    file: File,
  ) => Promise<{ uploadId: string; image: ImageRef }>;
  /** Tipo do produto: a guia da cliente diz "vai para trás da agenda/do caderno...". */
  productKind?: ProductKind;
  /** Avisos calculados (DPI baixo, texto que não cabe) para a tela mostrar. */
  onWarningsChange?: (warnings: EditorWarning[]) => void;
  className?: string;
}

export type EditorWarning =
  | { kind: "low_dpi"; dpi: number }
  | { kind: "text_overflow"; textBoxId: string }
  | { kind: "missing_glyphs"; textBoxId: string; chars: string[] };

export interface CoverPreview2DProps {
  spec: PrintSpec;
  design: CoverDesign;
  fonts: FontOption[];
  images: Record<string, ImageRef>;
  side?: "front" | "back";
  /** Largura em px na tela. */
  width: number;
  /** Mostra guias (sangria/margem/arame). Padrão: false. */
  showGuides?: boolean;
  className?: string;
}

/** Folha especial do 3D (entre a capa e o miolo). */
export type InsideLayer = { kind: "envelope" | "back_cover" | "calendar" };

export interface Accessories3D {
  envelopeHex: string | null;
  /** Arte do envelope estampado (frente do bolso); sem ela, só a cor. */
  envelopeImageUrl?: string | null;
  bookmarkHex: string | null;
  elasticHex: string | null;
}

export interface Preview3DProps {
  spec: PrintSpec;
  design: CoverDesign;
  fonts: FontOption[];
  images: Record<string, ImageRef>;
  backCover?: BackCover;
  wireColorHex: string;
  /** Tipo e diâmetro do arame escolhido (null/ausente = wire-o padrão). */
  wire?: WireSpec | null;
  /** Envelope canguru, marca-página e elástico escolhidos (cor; null = o produto não tem). */
  accessories?: Accessories3D;
  /** Imagem da página dupla do miolo escolhido (genérica pautada se ausente). */
  spreadImageUrl?: string | null;
  /** Folhas entre a capa e o miolo, na ordem em que a cliente vai virando no 3D. */
  insideLayers?: InsideLayer[];
  /** Tipo do produto: o botão diz "Abrir caderno", "Abrir planner"... */
  productKind?: ProductKind;
  className?: string;
}
