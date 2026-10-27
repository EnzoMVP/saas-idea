// Fontes de arquivos no navegador: .zip aberto em streaming (zip.js, acesso aleatório ao File, uma entrada
// por vez na memória) ou imagens soltas. Nada é lido inteiro até a hora de enviar.
import {
  type ArtContentType,
  classifyZipEntry,
  contentTypeFromName,
  MAX_ART_BYTES,
} from "@capaki/db/upload-rules";
import {
  BlobReader,
  configure,
  type Entry,
  type FileEntry,
  Uint8ArrayWriter,
  ZipReader,
} from "@zip.js/zip.js";

// Descompressão com o DecompressionStream nativo na thread principal (assíncrono). Evita workers do
// zip.js, que o bundler não resolve e que disputariam CPU com o pool do oxipng.
configure({ useWebWorkers: false });

/** Bytes lidos para achar o tamanho no cabeçalho (JPEG com miniatura EXIF grande pode precisar de mais). */
const HEAD_BYTES = 256 * 1024;

export interface UploadSource {
  id: string;
  fileName: string;
  /** Caminho dentro do .zip (para mostrar pastas), ou o próprio nome. */
  path: string;
  size: number;
  contentType: ArtContentType;
  read(): Promise<Uint8Array>;
  readHead(): Promise<Uint8Array>;
}

export interface SkippedFile {
  fileName: string;
  reason: string;
}

export interface CollectedSources {
  sources: UploadSource[];
  skipped: SkippedFile[];
  /** Fecha os .zip abertos (libera memória). */
  close(): Promise<void>;
}

let seq = 0;
const nextId = () => `f${++seq}`;

function fromFile(file: File, contentType: ArtContentType): UploadSource {
  return {
    id: nextId(),
    fileName: file.name,
    path: file.webkitRelativePath || file.name,
    size: file.size,
    contentType,
    read: async () => new Uint8Array(await file.arrayBuffer()),
    readHead: async () =>
      new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()),
  };
}

/** Lê só o começo de uma entrada do .zip: interrompe a descompressão ao juntar bytes suficientes. */
async function readEntryHead(entry: FileEntry): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const controller = new AbortController();
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      chunks.push(chunk);
      total += chunk.length;
      if (total >= HEAD_BYTES) controller.abort();
    },
  });
  try {
    await entry.getData(writable, { signal: controller.signal });
  } catch (err) {
    if (!controller.signal.aborted) throw err;
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

function fromEntry(
  entry: FileEntry,
  fileName: string,
  contentType: ArtContentType,
): UploadSource {
  return {
    id: nextId(),
    fileName,
    path: entry.filename,
    size: entry.uncompressedSize,
    contentType,
    read: () => entry.getData(new Uint8ArrayWriter()),
    readHead: () => readEntryHead(entry),
  };
}

const isZip = (f: File) =>
  /\.zip$/i.test(f.name) ||
  f.type === "application/zip" ||
  f.type === "application/x-zip-compressed";

/** Junta arquivos escolhidos (zips e imagens soltas) numa lista única de capas a enviar. */
export async function collectSources(
  files: readonly File[],
): Promise<CollectedSources> {
  const sources: UploadSource[] = [];
  const skipped: SkippedFile[] = [];
  const readers: ZipReader<Blob>[] = [];
  for (const file of files) {
    if (isZip(file)) {
      const reader = new ZipReader(new BlobReader(file));
      let entries: Entry[];
      try {
        entries = await reader.getEntries();
      } catch {
        skipped.push({
          fileName: file.name,
          reason: "Não conseguimos abrir este .zip (corrompido ou incompleto)",
        });
        continue;
      }
      readers.push(reader);
      for (const entry of entries) {
        const v = classifyZipEntry(
          entry.filename,
          entry.uncompressedSize,
          entry.directory,
        );
        if (v.kind === "skip")
          skipped.push({ fileName: v.fileName, reason: v.reason });
        else if (v.kind === "art" && !entry.directory)
          sources.push(fromEntry(entry, v.fileName, v.contentType));
      }
      continue;
    }
    const type = contentTypeFromName(file.name) ?? file.type;
    if (
      type === "image/png" ||
      type === "image/jpeg" ||
      type === "image/webp" ||
      type === "application/pdf"
    ) {
      if (file.size > MAX_ART_BYTES)
        skipped.push({ fileName: file.name, reason: "Maior que 80 MB" });
      else if (file.size === 0)
        skipped.push({ fileName: file.name, reason: "Arquivo vazio" });
      else sources.push(fromFile(file, type));
    } else
      skipped.push({
        fileName: file.name,
        reason:
          type === "image/heic"
            ? "Foto HEIC: exporte como JPG ou PNG"
            : "Formato não suportado (use PNG, JPG ou PDF)",
      });
  }
  return {
    sources,
    skipped,
    async close() {
      await Promise.all(readers.map((r) => r.close().catch(() => {})));
    },
  };
}
