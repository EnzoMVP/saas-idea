// Rótulos em português usados pelo PDF e pelas telas.

import type { BackCover, CoverType, Mm, PieceSide } from "./types";

export const COVER_TYPE_LABELS: Record<CoverType, string> = {
  flexible: "Capa flexível",
  hard_flush: "Capa dura (adesivo rente)",
  hard_wrap: "Capa dura com dobra",
};

export const PIECE_SIDE_LABELS: Record<PieceSide, string> = {
  front: "frente",
  back: "verso",
};

export function backCoverLabel(back: BackCover): string {
  switch (back.kind) {
    case "same_as_front":
      return "Igual à capa (sem textos)";
    case "art":
      return "Arte da biblioteca";
    case "solid":
      return `Cor sólida ${back.colorHex.toUpperCase()}`;
  }
}

/** mm no formato brasileiro: 155 → "155", 15.5 → "15,5". */
export function formatMm(mm: Mm): string {
  return mm.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}
