// Layout de texto de um modelo pronto (§6.6): regras puras usadas pela tela do painel.
// O layout é desenhado no tamanho padrão do produto (mesmo referencial da loja, ver lib/storefront/design.ts).
import type {
  BackgroundAdjust,
  CoverDesign,
  Size,
  TextBox,
} from "@capaki/print-engine";

export interface ArtBackground {
  artId: string;
  pixelSize: Size;
  /** Enquadramento manual do modelo no tamanho mostrado. */
  adjust?: BackgroundAdjust;
}

/** Layout que a loja usa para o modelo: o próprio, se houver; senão o padrão do produto. */
export function effectiveTextLayout(
  own: readonly TextBox[] | null | undefined,
  productDefault: readonly TextBox[],
): { boxes: TextBox[]; custom: boolean } {
  const custom = own != null;
  return {
    boxes: (custom ? own : productDefault).map((b) => ({ ...b })),
    custom,
  };
}

export function artDesign(
  art: ArtBackground,
  textBoxes: readonly TextBox[],
): CoverDesign {
  return {
    background: {
      kind: "art",
      artId: art.artId,
      pixelSize: art.pixelSize,
      ...(art.adjust ? { adjust: art.adjust } : {}),
    },
    textBoxes: [...textBoxes],
    backCover: { kind: "same_as_front" },
  };
}

/**
 * O fundo do modelo é sempre a capa: troca de fundo vinda do editor é desfeita. O enquadramento
 * pode mudar na tela (para conferir), mas não é salvo aqui.
 */
export function keepArtBackground(
  next: CoverDesign,
  art: ArtBackground,
): CoverDesign {
  const bg = next.background;
  const adjust =
    bg.kind === "art" && bg.artId === art.artId ? bg.adjust : art.adjust;
  return {
    ...artDesign({ ...art, adjust }, next.textBoxes),
    backCover: next.backCover,
  };
}

const canonical = (boxes: readonly TextBox[]) =>
  JSON.stringify(
    boxes.map((b) => ({
      id: b.id,
      text: b.text,
      fontId: b.fontId,
      colorHex: b.colorHex.toLowerCase(),
      gradient: b.gradient
        ? {
            toHex: b.gradient.toHex.toLowerCase(),
            direction: b.gradient.direction,
          }
        : null,
      fontSize: b.fontSize,
      x: b.x,
      y: b.y,
      width: b.width,
      align: b.align,
      locked: !!b.locked,
      plate: b.plate
        ? {
            enabled: b.plate.enabled,
            colorHex: b.plate.colorHex.toLowerCase(),
            opacity: b.plate.opacity,
            radius: b.plate.radius,
            padding: b.plate.padding,
          }
        : null,
    })),
  );

/** Mesmas caixas, na mesma ordem (ignora ordem das chaves e caixa do hex). */
export function sameTextLayout(
  a: readonly TextBox[],
  b: readonly TextBox[],
): boolean {
  return canonical(a) === canonical(b);
}
