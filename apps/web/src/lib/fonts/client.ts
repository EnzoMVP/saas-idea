// Carregamento de fontes no navegador.
//  - `loadPrintFont`: bytes → fontkit (`loadFont`), para desenhar o texto da cliente como contornos
//    (mesma função do PDF). Cache por id: cada fonte é baixada e analisada uma vez por página.
//  - `ensureCssFont`: registra a fonte no CSS só para pré-visualizações de interface (seletor de fontes).

import { loadFont, type PrintFont } from "@capaki/print-engine";
import type { FontOption } from "@/components/editor/contract";

const printFonts = new Map<string, Promise<PrintFont>>();
const resolved = new Map<string, PrintFont>();

/** Fonte já carregada (síncrono), ou undefined. */
export function getLoadedPrintFont(id: string): PrintFont | undefined {
  return resolved.get(id);
}

export function loadPrintFont(option: FontOption): Promise<PrintFont> {
  let pending = printFonts.get(option.id);
  if (!pending) {
    pending = fetch(option.url)
      .then((res) => {
        if (!res.ok) throw new Error(`fonte ${option.family}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        const font = loadFont(buf);
        resolved.set(option.id, font);
        return font;
      });
    // Falhou? Permite tentar de novo depois.
    pending.catch(() => printFonts.delete(option.id));
    printFonts.set(option.id, pending);
  }
  return pending;
}

const cssFonts = new Map<string, Promise<void>>();

/** Nome de família CSS estável para um fontId (evita colisão com fontes do sistema). */
export function cssFamilyFor(fontId: string): string {
  return `capaki-${fontId.replace(/[^a-zA-Z0-9-]/g, "-")}`;
}

/** Registra a fonte via FontFace (para prévias de UI) e resolve quando estiver pronta. */
export function ensureCssFont(option: FontOption): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined")
    return Promise.resolve();
  let pending = cssFonts.get(option.id);
  if (!pending) {
    const face = new FontFace(cssFamilyFor(option.id), `url(${option.url})`, {
      display: "swap",
    });
    pending = face.load().then((loaded) => {
      document.fonts.add(loaded);
    });
    pending.catch(() => cssFonts.delete(option.id));
    cssFonts.set(option.id, pending);
  }
  return pending;
}
