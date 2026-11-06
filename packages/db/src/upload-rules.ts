// Regras de upload compartilhadas (navegador, API e worker). Puro: seguro para importar no cliente.

const MB = 1024 * 1024;

/** Uma capa (PNG/JPG; PDF só dentro de .zip ou solto no computador). */
export const MAX_ART_BYTES = 80 * MB;
/** Pacote .zip enviado inteiro (caminho do celular). */
export const MAX_ZIP_BYTES = 4 * 1024 * MB;
/** Entradas aceitas por pacote (proteção contra zip bomb / pacotes absurdos). */
export const MAX_ZIP_ENTRIES = 3000;
/** Imagem da cliente ("faça você mesmo"). §4.3 */
export const MAX_CUSTOMER_BYTES = 25 * MB;
/** Partes do multipart: todas iguais exceto a última (exigência do R2). */
export const MULTIPART_PART_BYTES = 8 * MB;

export const ART_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;
export type ArtContentType = (typeof ART_CONTENT_TYPES)[number];

export const CUSTOMER_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/heif",
] as const;
export type CustomerContentType = (typeof CUSTOMER_CONTENT_TYPES)[number];

/** Miolo da cliente ("faça você mesmo"): PDF até 50 MB. §4.3 */
export const MAX_CUSTOMER_INTERIOR_BYTES = 50 * MB;

/** O que a cliente pode enviar em cada lugar (capa, miolo, envelope canguru). §4.3 */
export const CUSTOMER_FILE_RULES = {
  cover: { types: CUSTOMER_CONTENT_TYPES, maxBytes: MAX_CUSTOMER_BYTES },
  interior: {
    types: ["application/pdf"],
    maxBytes: MAX_CUSTOMER_INTERIOR_BYTES,
  },
  envelope: {
    types: [...CUSTOMER_CONTENT_TYPES, "application/pdf"],
    maxBytes: MAX_CUSTOMER_BYTES,
  },
} as const satisfies Record<
  string,
  { types: readonly string[]; maxBytes: number }
>;
export type CustomerFileTarget = keyof typeof CUSTOMER_FILE_RULES;

/**
 * Tipo aceito para o arquivo da cliente naquele lugar: o informado pelo navegador ou, se vier vazio
 * (HEIC no Windows, PDF em alguns celulares), o deduzido pelo nome. Null se o formato não é aceito.
 */
export function customerContentType(
  target: CustomerFileTarget,
  fileName: string,
  declared: string,
): string | null {
  const allowed: readonly string[] = CUSTOMER_FILE_RULES[target].types;
  const byName = contentTypeFromName(fileName);
  const type =
    declared === "image/heif" ? "image/heic" : declared || byName || "";
  if (allowed.includes(type)) return type;
  // Navegador mandou um tipo genérico (application/octet-stream), mas o nome é de um formato aceito.
  if (byName && allowed.includes(byName)) return byName;
  return null;
}

export const isPdfType = (type: string | null | undefined) =>
  type === "application/pdf";

const EXT_TYPES: Record<string, ArtContentType | "image/heic"> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  heic: "image/heic",
  heif: "image/heic",
};

export const extOf = (name: string) =>
  /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";

/** Extensão do arquivo guardado para um Content-Type aceito. */
export function extForContentType(type: string): string {
  switch (type) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "application/pdf":
      return "pdf";
    case "image/heic":
    case "image/heif":
      return "heic";
    default:
      return "bin";
  }
}

/** Content-Type pelo nome (o navegador às vezes manda vazio, ex.: HEIC no Windows). */
export function contentTypeFromName(
  name: string,
): ArtContentType | "image/heic" | null {
  return EXT_TYPES[extOf(name)] ?? null;
}

export type ZipEntryVerdict =
  | { kind: "art"; contentType: ArtContentType; fileName: string }
  | { kind: "ignore" } // lixo de sistema: nem aparece no relatório
  | { kind: "skip"; fileName: string; reason: string };

/** Nome sem pastas (o relatório mostra só o arquivo). */
export const baseName = (path: string) =>
  path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** Decide o que fazer com uma entrada de .zip. */
export function classifyZipEntry(
  path: string,
  uncompressedSize: number,
  directory = false,
): ZipEntryVerdict {
  if (directory) return { kind: "ignore" };
  const parts = path.split(/[\\/]/);
  const name = parts[parts.length - 1] ?? "";
  if (
    !name ||
    parts.some((p) => p === "__MACOSX") ||
    name.startsWith(".") ||
    /^(thumbs\.db|desktop\.ini)$/i.test(name)
  )
    return { kind: "ignore" };
  const type = contentTypeFromName(name);
  if (!type || type === "image/heic")
    return {
      kind: "skip",
      fileName: name,
      reason: "Formato não suportado (use PNG, JPG ou PDF)",
    };
  if (uncompressedSize === 0)
    return { kind: "skip", fileName: name, reason: "Arquivo vazio" };
  if (uncompressedSize > MAX_ART_BYTES)
    return { kind: "skip", fileName: name, reason: "Maior que 80 MB" };
  return { kind: "art", contentType: type, fileName: name };
}

/** Rótulo amigável de tamanho em bytes ("12,4 MB"). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * MB)
    return `${(bytes / MB).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  return `${(bytes / (1024 * MB)).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} GB`;
}
