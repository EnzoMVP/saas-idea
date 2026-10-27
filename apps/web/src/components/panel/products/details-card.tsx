"use client";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import { useState } from "react";
import { ImageUpload } from "@/components/panel/image-upload";
import { Button } from "@/components/ui/button";
import {
  setProductActive,
  setProductPhoto,
  updateProduct,
} from "@/app/painel/produtos/actions";
import {
  type ProductDetailsDraft,
  ProductDetailsFields,
} from "./product-details-fields";
import type { EditorProduct } from "./types";
import { useRun } from "./use-run";

export function DetailsCard({ product }: { product: EditorProduct }) {
  const initial: ProductDetailsDraft = {
    name: product.name,
    kind: product.kind,
    description: product.description ?? "",
  };
  const [draft, setDraft] = useState(initial);
  const { run, pending } = useRun();
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  return (
    <div className="grid grid-cols-1 gap-5">
      <ProductDetailsFields value={draft} onChange={setDraft} showDescription />
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Foto do produto (opcional)</p>
        <ImageUpload
          target={{ kind: "productPhoto", productId: product.id }}
          maxSide={1200}
          previewUrl={product.photoUrl}
          label="Escolher foto"
          emptyHint="Uma foto real do produto pronto ajuda a vender."
          onUploaded={async (key) => {
            const r = await setProductPhoto(product.id, key);
            if (!r.ok) throw new Error(r.error);
          }}
          onRemove={async () => {
            await setProductPhoto(product.id, null);
          }}
        />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          className="h-11 rounded-xl px-6 text-base font-semibold"
          disabled={!dirty || pending}
          onClick={() =>
            run(
              () =>
                updateProduct(product.id, {
                  ...draft,
                  description: draft.description || null,
                }),
              "Produto salvo!",
            )
          }
        >
          {pending ? "Salvando..." : "Salvar"}
        </Button>
        <Button
          variant="ghost"
          className="h-11 rounded-xl text-muted-foreground"
          disabled={pending}
          onClick={() =>
            run(
              () => setProductActive(product.id, !product.active),
              product.active
                ? "Produto arquivado. Ele sumiu da loja."
                : "Produto de volta na loja!",
            )
          }
        >
          {product.active ? <ArchiveIcon /> : <ArchiveRestoreIcon />}
          {product.active ? "Arquivar produto" : "Reativar produto"}
        </Button>
      </div>
    </div>
  );
}
