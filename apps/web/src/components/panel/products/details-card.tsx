"use client";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import { useId, useState } from "react";
import {
  setProductActive,
  setProductCustomerFiles,
  setProductPhoto,
  updateProduct,
} from "@/app/painel/produtos/actions";
import { ImageUpload } from "@/components/panel/image-upload";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
      <CustomerFilesSetting product={product} />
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

/** "Faça você mesmo": a cliente pode trocar o miolo / o envelope pelo próprio arquivo (salva na hora). */
function CustomerFilesSetting({ product }: { product: EditorProduct }) {
  const [accepts, setAccepts] = useState({
    interior: product.acceptsCustomerInterior,
    envelope: product.acceptsCustomerEnvelope,
  });
  const { run, pending } = useRun();
  const change = (key: "interior" | "envelope", value: boolean) => {
    const next = { ...accepts, [key]: value };
    setAccepts(next);
    run(
      () => setProductCustomerFiles(product.id, next),
      value
        ? "A cliente pode mandar o próprio arquivo."
        : "Agora só as suas opções aparecem.",
    );
  };
  const row = "flex items-start justify-between gap-3 py-2";
  const id = useId();
  return (
    <div className="grid gap-1">
      <p className="text-sm font-semibold">Arquivos da cliente</p>
      <p className="text-xs text-muted-foreground">
        No &ldquo;Faça você mesmo&rdquo;, a cliente pode mandar o próprio
        arquivo no lugar das suas opções. Ele chega no pedido do jeito que ela
        enviou, para você baixar.
      </p>
      <label className={row} htmlFor={`${id}-interior`}>
        <span className="text-sm">
          Aceitar o miolo da cliente
          <span className="block text-xs text-muted-foreground">
            PDF com as páginas, até 50 MB.
          </span>
        </span>
        <Switch
          id={`${id}-interior`}
          checked={accepts.interior}
          disabled={pending}
          onCheckedChange={(v) => change("interior", v)}
        />
      </label>
      <label className={row} htmlFor={`${id}-envelope`}>
        <span className="text-sm">
          Aceitar o envelope canguru da cliente
          <span className="block text-xs text-muted-foreground">
            Imagem ou PDF, até 25 MB.
          </span>
        </span>
        <Switch
          id={`${id}-envelope`}
          checked={accepts.envelope}
          disabled={pending}
          onCheckedChange={(v) => change("envelope", v)}
        />
      </label>
    </div>
  );
}
