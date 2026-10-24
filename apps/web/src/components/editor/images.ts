"use client";
// Carregamento de imagens de fundo (sempre a versão web). Cache por URL; `crossOrigin` para que o canvas
// possa virar textura do 3D. Se o servidor não mandar CORS, tenta sem (o 2D funciona; o 3D cai no 2D).

import { useEffect, useMemo, useState } from "react";
import type { ImageRef } from "./contract";

const cache = new Map<string, Promise<HTMLImageElement>>();
const ready = new Map<string, HTMLImageElement>();

function load(url: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`imagem: ${url}`));
    img.src = url;
  });
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  let pending = cache.get(url);
  if (!pending) {
    const isLocal = url.startsWith("blob:") || url.startsWith("data:");
    pending = load(url, !isLocal)
      .catch(() => load(url, false))
      .then((img) => {
        ready.set(url, img);
        return img;
      });
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending;
}

export function getLoadedImage(url: string): HTMLImageElement | undefined {
  return ready.get(url);
}

/** Imagens carregadas por chave (artId/uploadId), para as chaves pedidas. */
export function useImages(
  images: Record<string, ImageRef>,
  keys: string[],
): Record<string, HTMLImageElement> {
  const [tick, bump] = useState(0);
  const urls = keys.flatMap((k) => {
    const url = images[k]?.url;
    return url ? [url] : [];
  });
  const signature = urls.join("|");
  useEffect(() => {
    let alive = true;
    for (const url of signature ? signature.split("|") : []) {
      if (!ready.has(url))
        loadImage(url)
          .then(() => alive && bump((n) => n + 1))
          .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [signature]);
  const keySig = keys.join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: identidade estável enquanto nada muda.
  return useMemo(() => {
    const out: Record<string, HTMLImageElement> = {};
    for (const k of keys) {
      const url = images[k]?.url;
      const img = url ? ready.get(url) : undefined;
      if (img) out[k] = img;
    }
    return out;
  }, [keySig, signature, tick]);
}
