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

/**
 * Grupos em que a cliente do "faça você mesmo" pode mandar o próprio arquivo no lugar das opções da
 * vendedora: miolo (PDF) e envelope canguru (imagem ou PDF). §4.3
 */
export const CUSTOMER_FILE_GROUP_KINDS = ["interior", "envelope"] as const;
export type CustomerFileGroupKind = (typeof CUSTOMER_FILE_GROUP_KINDS)[number];

export function isCustomerFileGroupKind(
  kind: string,
): kind is CustomerFileGroupKind {
  return (CUSTOMER_FILE_GROUP_KINDS as readonly string[]).includes(kind);
}

/** `optionIds[groupId]` quando a cliente escolheu o próprio arquivo: `file:<uploadId>`. */
const CUSTOMER_FILE_PREFIX = "file:";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function customerFileOptionId(uploadId: string): string {
  return `${CUSTOMER_FILE_PREFIX}${uploadId}`;
}

/** Id do upload quando a escolha é o arquivo da cliente; null caso contrário. */
export function customerFileUploadId(
  optionId: string | undefined,
): string | null {
  if (!optionId?.startsWith(CUSTOMER_FILE_PREFIX)) return null;
  const id = optionId.slice(CUSTOMER_FILE_PREFIX.length);
  return UUID.test(id) ? id : null;
}

/** Rótulo da escolha "meu arquivo" no pedido, no carrinho e no PDF. */
export function customerFileLabel(
  kind: CustomerFileGroupKind,
  fileName: string,
): string {
  return `${kind === "interior" ? "Miolo da cliente" : "Envelope da cliente"}: ${fileName}`;
}
