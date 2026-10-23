// Fixtures dos testes do editor (só Node/vitest).
import { readFileSync } from "node:fs";
import {
  type CoverDesign,
  DEFAULT_SPEC,
  loadFont,
  type PrintFont,
  type PrintSpec,
  type TextBox,
} from "@capaki/print-engine";

const fontsDir = new URL(
  "../../../../../packages/print-engine/assets/fonts/",
  import.meta.url,
);

export const FONT_BYTES = {
  regular: new Uint8Array(
    readFileSync(new URL("NotoSans-Regular.ttf", fontsDir)),
  ),
  bold: new Uint8Array(readFileSync(new URL("NotoSans-Bold.ttf", fontsDir))),
};

export const FONTS: Record<string, PrintFont> = {
  "platform:noto": loadFont(FONT_BYTES.regular),
  "platform:noto-bold": loadFont(FONT_BYTES.bold),
};

export const fontFor = (id: string): PrintFont | undefined => FONTS[id];

export const SPEC: PrintSpec = {
  ...DEFAULT_SPEC,
  trimWidth: 155,
  trimHeight: 215,
  coverType: "hard_wrap",
};

export function box(patch: Partial<TextBox> = {}): TextBox {
  return {
    id: "nome",
    text: "Ana Clara",
    fontId: "platform:noto",
    colorHex: "#3b2f2f",
    fontSize: 12,
    x: 40,
    y: 150,
    width: 100,
    align: "center",
    ...patch,
  };
}

export function design(textBoxes: TextBox[] = [box()]): CoverDesign {
  return {
    background: {
      kind: "art",
      artId: "art-1",
      pixelSize: { width: 2200, height: 2900 },
    },
    textBoxes,
    backCover: { kind: "same_as_front" },
  };
}
