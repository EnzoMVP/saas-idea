// "Faça você mesmo": frases curtas do que a cliente escolhe no produto, a partir dos grupos de opções.
import type { OptionGroupKind } from "@capaki/db/schema";
import type { MaterialSummaryView } from "./types";

const PLURAL: Record<
  Exclude<OptionGroupKind, "info">,
  (n: number) => string
> = {
  wire: (n) => `${n} cores de arame`,
  back_cover: (n) => `${n} contracapas`,
  interior: (n) => `${n} opções de miolo`,
  envelope: (n) => `${n} envelopes canguru`,
  bookmark: (n) => `${n} marca-páginas`,
  elastic: (n) => `${n} cores de elástico`,
};

const SINGLE: Record<Exclude<OptionGroupKind, "info">, string> = {
  wire: "Arame",
  back_cover: "Contracapa",
  interior: "Miolo",
  envelope: "Envelope canguru",
  bookmark: "Marca-página",
  elastic: "Elástico",
};

/** Um item por grupo com opções, na ordem da vendedora. */
export function summarizeMaterials(
  groups: { name: string; kind: OptionGroupKind; optionNames: string[] }[],
): MaterialSummaryView[] {
  return groups.flatMap((g): MaterialSummaryView[] => {
    const n = g.optionNames.length;
    if (n === 0) return [];
    const only = g.optionNames[0] ?? "";
    if (g.kind === "info")
      return [
        { kind: g.kind, label: `${g.name}: ${n > 1 ? `${n} opções` : only}` },
      ];
    return [
      {
        kind: g.kind,
        label: n > 1 ? PLURAL[g.kind](n) : `${SINGLE[g.kind]} ${only}`.trim(),
      },
    ];
  });
}
