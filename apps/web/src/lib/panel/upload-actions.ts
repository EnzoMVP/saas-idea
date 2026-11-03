"use server";
// URLs assinadas (PUT) para o navegador enviar imagens pequenas direto ao armazenamento.
// Os arquivos chegam já reduzidos pelo navegador (ver components/panel/image-upload.tsx).
import { schema, withStore } from "@capaki/db";
import { ensureBucket, keys, signedPutUrl } from "@capaki/storage";
import { eq } from "drizzle-orm";
import { requireSeller } from "@/lib/auth/session";

export type UploadTarget =
  | { kind: "avatar" }
  | { kind: "banner" }
  | { kind: "productPhoto"; productId: string }
  | { kind: "optionPhoto"; optionId: string }
  | { kind: "optionSpread"; optionId: string }
  | { kind: "optionPattern"; optionId: string }
  /** Miolo ou envelope estampado em "Meus materiais" (a chave vai junto ao salvar o material). */
  | { kind: "materialImage" };

const CONTENT_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

let bucketReady: Promise<void> | undefined;

export async function createImageUpload(
  target: UploadTarget,
  contentType: string,
): Promise<
  { ok: true; url: string; key: string } | { ok: false; error: string }
> {
  const { store } = await requireSeller();
  const ext = CONTENT_TYPES[contentType];
  if (!ext) return { ok: false, error: "Envie uma imagem JPG, PNG ou WebP." };

  let key: string;
  switch (target.kind) {
    case "avatar":
      key = keys.avatar(store.id, ext);
      break;
    case "banner":
      key = keys.banner(store.id, ext);
      break;
    case "productPhoto": {
      const found = await withStore(store.id, (tx) =>
        tx
          .select({ id: schema.products.id })
          .from(schema.products)
          .where(eq(schema.products.id, target.productId)),
      );
      if (found.length === 0)
        return { ok: false, error: "Produto não encontrado." };
      key = keys.productPhoto(store.id, target.productId, ext);
      break;
    }
    case "materialImage":
      key = keys.materialImage(store.id, crypto.randomUUID(), ext);
      break;
    case "optionPhoto":
    case "optionSpread":
    case "optionPattern": {
      const found = await withStore(store.id, (tx) =>
        tx
          .select({ id: schema.options.id })
          .from(schema.options)
          .where(eq(schema.options.id, target.optionId)),
      );
      if (found.length === 0)
        return { ok: false, error: "Opção não encontrada." };
      key = {
        optionPhoto: keys.optionPhoto,
        optionSpread: keys.optionSpread,
        optionPattern: keys.optionPattern,
      }[target.kind](store.id, target.optionId, ext);
      break;
    }
  }

  if (process.env.NODE_ENV !== "production") {
    bucketReady ??= ensureBucket().catch((err: unknown) => {
      bucketReady = undefined;
      throw err;
    });
    await bucketReady;
  }
  return { ok: true, url: await signedPutUrl(key, contentType, 600), key };
}
