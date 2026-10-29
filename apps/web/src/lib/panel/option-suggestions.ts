// Sugestões editáveis de grupos de opções no primeiro uso (spec §6.2 etapa 3, §6.4).
import type { BackCover } from "@capaki/print-engine";

import type { GroupKind } from "./product-input";

export type SuggestedGroupKind = GroupKind;

export interface SuggestedOption {
  name: string;
  colorHex?: string;
  backCover?: BackCover;
}

export interface SuggestedGroup {
  /** Identificador estável na tela (não vai para o banco). */
  id: string;
  name: string;
  kind: SuggestedGroupKind;
  options: SuggestedOption[];
}

export const GROUP_KIND_LABELS: Record<SuggestedGroupKind, string> = {
  wire: "Arame (cor no 3D)",
  back_cover: "Contracapa",
  interior: "Miolo",
  envelope: "Envelope canguru",
  bookmark: "Marca-página",
  elastic: "Elástico",
  info: "Informativo",
};

export const GROUP_KIND_HINTS: Record<SuggestedGroupKind, string> = {
  wire: "Cada item tem uma cor, usada na prévia 3D.",
  back_cover: "Define a peça de trás: igual à capa, cor lisa ou arte.",
  interior: "Páginas de dentro. Pode ter foto da página aberta para o 3D.",
  envelope: "Bolso por dentro da capa. A cor aparece na prévia 3D.",
  bookmark: "Fita que sai do miolo. A cor aparece na prévia 3D.",
  elastic: "Elástico que fecha o caderno. A cor aparece na prévia 3D.",
  info: "Só aparece nos detalhes do pedido (ex.: calendário, tipo de página).",
};

export function suggestedGroups(
  productKind: "agenda" | "caderno" | "planner" | "outro",
): SuggestedGroup[] {
  const groups: SuggestedGroup[] = [
    {
      id: "wire",
      name: "Cor do arame",
      kind: "wire",
      options: [
        { name: "Dourado", colorHex: "#c9a227" },
        { name: "Prata", colorHex: "#c0c0c0" },
        { name: "Rosê", colorHex: "#d8a1a4" },
        { name: "Preto", colorHex: "#1f1f1f" },
        { name: "Branco", colorHex: "#f5f5f5" },
      ],
    },
    {
      id: "back",
      name: "Contracapa",
      kind: "back_cover",
      options: [
        { name: "Igual à capa", backCover: { kind: "same_as_front" } },
        {
          name: "Rosa clarinho",
          backCover: { kind: "solid", colorHex: "#f6dfe4" },
        },
        { name: "Bege", backCover: { kind: "solid", colorHex: "#efe6d8" } },
        { name: "Branca", backCover: { kind: "solid", colorHex: "#ffffff" } },
      ],
    },
    {
      id: "interior",
      name: "Miolo",
      kind: "interior",
      options:
        productKind === "caderno"
          ? [{ name: "Pautado" }, { name: "Quadriculado" }, { name: "Liso" }]
          : [
              { name: "Floral" },
              { name: "Minimalista" },
              { name: "Pautado simples" },
            ],
    },
  ];
  if (productKind === "agenda" || productKind === "planner") {
    groups.push({
      id: "calendar",
      name: "Calendário",
      kind: "info",
      options: [{ name: "Semanal" }, { name: "Diário" }, { name: "Mensal" }],
    });
  }
  return groups;
}
