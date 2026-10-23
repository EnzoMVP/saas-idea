// Fontes da interface embutidas no pacote (Noto Sans, OFL — ver assets/fonts/OFL.txt).
// Lidas do disco relativo a este arquivo; se o worker for empacotado (bundle), copie
// `assets/fonts` junto ou passe `uiFonts` explicitamente.

import { readFileSync } from "node:fs";
import type { UiFonts } from "./types";

let cached: UiFonts | undefined;

export function loadBundledUiFonts(): UiFonts {
  cached ??= {
    regular: new Uint8Array(
      readFileSync(
        new URL("../../assets/fonts/NotoSans-Regular.ttf", import.meta.url),
      ),
    ),
    bold: new Uint8Array(
      readFileSync(
        new URL("../../assets/fonts/NotoSans-Bold.ttf", import.meta.url),
      ),
    ),
  };
  return cached;
}
