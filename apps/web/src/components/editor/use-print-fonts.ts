"use client";
// Fontes (fontkit) usadas pelo design: carrega uma vez por id (cache do módulo) e avisa quando chegam.

import type { PrintFont } from "@capaki/print-engine";
import { useCallback, useEffect, useState } from "react";
import { getLoadedPrintFont, loadPrintFont } from "@/lib/fonts/client";
import type { FontOption } from "./contract";

export interface PrintFontsState {
  fontFor: (fontId: string) => PrintFont | undefined;
  /** Alguma fonte pedida ainda está carregando. */
  loading: boolean;
  /** Ids que falharam ou não existem na lista. */
  failed: string[];
  /** Muda a cada fonte carregada (para memos). */
  version: number;
}

export function usePrintFonts(
  fonts: FontOption[],
  fontIds: string[],
): PrintFontsState {
  const [version, setVersion] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const wanted = [...new Set(fontIds)].sort().join("|");

  useEffect(() => {
    let alive = true;
    for (const id of wanted ? wanted.split("|") : []) {
      if (getLoadedPrintFont(id)) continue;
      const option = fonts.find((f) => f.id === id);
      if (!option) {
        setFailed((f) => (f.includes(id) ? f : [...f, id]));
        continue;
      }
      loadPrintFont(option)
        .then(() => alive && setVersion((v) => v + 1))
        .catch(
          () => alive && setFailed((f) => (f.includes(id) ? f : [...f, id])),
        );
    }
    return () => {
      alive = false;
    };
  }, [wanted, fonts]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: nova identidade a cada fonte carregada.
  const fontFor = useCallback(
    (id: string) => getLoadedPrintFont(id),
    [version],
  );
  const loading = wanted
    .split("|")
    .some((id) => id && !getLoadedPrintFont(id) && !failed.includes(id));
  return { fontFor, loading, failed, version };
}
