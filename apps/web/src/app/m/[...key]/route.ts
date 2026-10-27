// GET /m/{key}: entrega imagens derivadas do armazenamento privado com cache longo.
// Só chaves permitidas por `mediaPolicy` (originais, PDFs e fontes → 404).
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { bucket, s3 } from "@capaki/storage";
import type { NextRequest } from "next/server";
import {
  MEDIA_CONTENT_TYPES,
  mediaCacheControl,
  mediaPolicy,
} from "@/lib/media";

const notFound = () =>
  new Response("Não encontrado", {
    status: 404,
    headers: { "Cache-Control": "public, max-age=60" },
  });

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/m/[...key]">,
) {
  const { key: parts } = await ctx.params;
  const key = parts.map((p) => decodeURIComponent(p)).join("/");
  const policy = mediaPolicy(key);
  if (!policy) return notFound();

  try {
    const res = await s3().send(
      new GetObjectCommand({
        Bucket: bucket(),
        Key: key,
        IfNoneMatch: request.headers.get("if-none-match") ?? undefined,
      }),
    );
    if (!res.Body) return notFound();
    const ext = key.slice(key.lastIndexOf(".") + 1);
    const headers = new Headers({
      "Content-Type": MEDIA_CONTENT_TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": mediaCacheControl(
        policy,
        request.nextUrl.searchParams.has("v"),
      ),
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-site",
    });
    if (res.ETag) headers.set("ETag", res.ETag);
    if (res.ContentLength != null)
      headers.set("Content-Length", String(res.ContentLength));
    return new Response(res.Body.transformToWebStream(), { headers });
  } catch (err) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (e.$metadata?.httpStatusCode === 304)
      return new Response(null, {
        status: 304,
        headers: {
          "Cache-Control": mediaCacheControl(
            policy,
            request.nextUrl.searchParams.has("v"),
          ),
        },
      });
    if (e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404)
      return notFound();
    console.error("[media]", key, err);
    return new Response("Erro ao carregar a imagem", { status: 502 });
  }
}
