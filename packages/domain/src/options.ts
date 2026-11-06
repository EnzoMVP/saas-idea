// Grupos de opções do produto: quais a cliente pode deixar "sem" (§4.2, §6.4).

/** Valor de `optionIds[groupId]` quando a cliente escolhe "sem" num grupo de acessório. */
export const NO_OPTION = "none";

/**
 * Acessórios que a cliente pode tirar (envelope canguru, marca-página, elástico), mesmo com o padrão da
 * vendedora já marcado. Arame, contracapa, miolo e os informativos continuam obrigatórios.
 */
export const OPTIONAL_GROUP_KINDS = [
  "envelope",
  "bookmark",
  "elastic",
] as const;
export type OptionalGroupKind = (typeof OPTIONAL_GROUP_KINDS)[number];

export function isOptionalGroupKind(kind: string): kind is OptionalGroupKind {
  return (OPTIONAL_GROUP_KINDS as readonly string[]).includes(kind);
}

/** A escolha é "sem" (e o grupo permite). */
export function isNoOption(
  kind: string,
  optionId: string | undefined,
): boolean {
  return optionId === NO_OPTION && isOptionalGroupKind(kind);
}

/** Rótulo da escolha "sem" de cada acessório (fixo: o nome do grupo é livre na vendedora). */
export const NO_OPTION_LABELS: Record<OptionalGroupKind, string> = {
  envelope: "Sem envelope canguru",
  bookmark: "Sem marca-página",
  elastic: "Sem elástico",
};

export function noOptionLabel(kind: OptionalGroupKind): string {
  return NO_OPTION_LABELS[kind];
}
