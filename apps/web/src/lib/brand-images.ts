// Imagens da marca Capricha (recortes da identidade visual em public/brand) para ImageResponse
// (ícones do PWA e imagem de compartilhamento), que precisam da imagem embutida como data URI.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const BRAND_CREAM = "#FDF0EB";

export async function brandImageDataUri(
  file: "capricha-logo.png" | "capricha-icone.png" | "capricha-app.png",
): Promise<string> {
  const data = await readFile(join(process.cwd(), "public", "brand", file));
  return `data:image/png;base64,${data.toString("base64")}`;
}
