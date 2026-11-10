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

// ── Opções liberadas num modelo pronto (§6.6) ─────────────────────────────────

/** Opções que a cliente vê num modelo pronto: as do produto menos as que a vendedora tirou do modelo. */
export function modelOptions<T extends { id: string }>(
  options: readonly T[],
  hiddenOptionIds: readonly string[],
): T[] {
  if (hiddenOptionIds.length === 0) return [...options];
  const hidden = new Set(hiddenOptionIds);
  return options.filter((o) => !hidden.has(o.id));
}

export type HiddenOptionsCheck =
  | { ok: true; hiddenOptionIds: string[] }
  | { ok: false; message: string };

/**
 * Confere as opções que a vendedora tirou de um modelo. Ids de fora do produto são descartados; grupo
 * obrigatório (arame, miolo, contracapa...) fica com pelo menos uma opção; acessório pode ficar sem
 * nenhuma (o modelo não tem elástico, por exemplo); a escolha da vendedora para o modelo (o arame dele)
 * continua liberada.
 */
export function checkHiddenOptions(
  groups: readonly {
    id: string;
    name: string;
    kind: string;
    options: readonly { id: string }[];
  }[],
  hiddenOptionIds: readonly string[],
  modelChoices: Record<string, string> = {},
): HiddenOptionsCheck {
  const wanted = new Set(hiddenOptionIds);
  const out: string[] = [];
  for (const g of groups) {
    const hiddenHere = g.options.filter((o) => wanted.has(o.id));
    if (hiddenHere.length === 0) continue;
    const choice = modelChoices[g.id];
    if (choice && hiddenHere.some((o) => o.id === choice))
      return {
        ok: false,
        message: `A opção escolhida para o modelo em "${g.name}" precisa continuar marcada.`,
      };
    if (!isOptionalGroupKind(g.kind) && hiddenHere.length === g.options.length)
      return {
        ok: false,
        message: `Deixe pelo menos uma opção marcada em "${g.name}".`,
      };
    out.push(...hiddenHere.map((o) => o.id));
  }
  return { ok: true, hiddenOptionIds: out };
}

/**
 * Opção que a prévia de um modelo mostra num grupo (arame, elástico, marca-página): a escolhida para o
 * modelo, senão o padrão do produto, senão a primeira — sempre entre as que o modelo deixou marcadas.
 * Sem nenhuma marcada (o modelo vai sem), undefined.
 */
export function previewOptionId(
  group: { defaultOptionId: string | null; options: readonly { id: string }[] },
  modelChoice: string | undefined,
  hiddenOptionIds: readonly string[] = [],
): string | undefined {
  const shown = modelOptions(group.options, hiddenOptionIds);
  return (
    shown.find((o) => o.id === modelChoice)?.id ??
    shown.find((o) => o.id === group.defaultOptionId)?.id ??
    shown[0]?.id
  );
}
