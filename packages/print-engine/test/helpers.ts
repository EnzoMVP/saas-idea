// Utilitários de teste: gabaritos e fonte embutida.

import { readFileSync } from "node:fs";
import { loadFont, type PrintFont } from "../src";
import { DEFAULT_SPEC } from "../src/presets";
import type { CoverType, PrintSpec } from "../src/types";

export function spec(
  trimWidth: number,
  trimHeight: number,
  coverType: CoverType = "flexible",
  overrides: Partial<PrintSpec> = {},
): PrintSpec {
  return { ...DEFAULT_SPEC, trimWidth, trimHeight, coverType, ...overrides };
}

export const A5 = spec(155, 215);
export const A6 = spec(112, 153);
export const COLEGIAL = spec(177, 245);
export const UNIVERSITARIO = spec(207, 280);

export function fontBytes(name = "NotoSans-Regular.ttf"): Uint8Array {
  return new Uint8Array(
    readFileSync(new URL(`../assets/fonts/${name}`, import.meta.url)),
  );
}

let cached: PrintFont | undefined;
export function notoSans(): PrintFont {
  cached ??= loadFont(fontBytes());
  return cached;
}
