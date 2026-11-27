// Endereço público para redirecionar em route handlers. Atrás do túnel, `request.url` vem com o endereço
// interno do servidor (https://0.0.0.0:3000/...): monta a URL pelo Host que o navegador usou.
import { APP_URL } from "@/lib/brand";

export function publicUrl(request: Request, path: string): URL {
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host && !host.startsWith("0.0.0.0")) {
    const proto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
      new URL(request.url).protocol.replace(":", "");
    return new URL(path, `${proto}://${host}`);
  }
  return new URL(path, APP_URL);
}
