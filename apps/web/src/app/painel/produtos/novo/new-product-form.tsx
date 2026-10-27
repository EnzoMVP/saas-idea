"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/panel/form";
import {
  type ProductDetailsDraft,
  ProductDetailsFields,
  suggestedProductName,
} from "@/components/panel/products/product-details-fields";
import {
  newSizeDraft,
  type SizeDraft,
  SizeFields,
  sizeDraftToInput,
} from "@/components/panel/products/size-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { suggestedGroups } from "@/lib/panel/option-suggestions";
import { createProduct } from "../actions";

export function NewProductForm() {
  const router = useRouter();
  const [details, setDetails] = useState<ProductDetailsDraft>({
    kind: "agenda",
    name: suggestedProductName("agenda"),
    description: "",
  });
  const [size, setSize] = useState<SizeDraft>(() => newSizeDraft());
  const [withOptions, setWithOptions] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    const input = sizeDraftToInput(size);
    if (!input.ok) {
      setPriceError(input.error);
      return;
    }
    setPriceError(null);
    setPending(true);
    setError(null);
    const groups = withOptions
      ? suggestedGroups(details.kind).map(({ id: _id, ...g }) => g)
      : undefined;
    const result = await createProduct({
      details: { ...details, description: details.description || null },
      size: input.input,
      groups,
    });
    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    toast.success("Produto criado!");
    router.push(`/painel/produtos/${result.productId}`);
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <FormError message={error} />
      <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-6">
        <ProductDetailsFields
          value={details}
          onChange={setDetails}
          showDescription
        />
      </section>
      <section className="min-w-0 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 sm:p-6">
        <h2 className="mb-1 text-lg font-semibold">Primeiro tamanho</h2>
        <p className="mb-5 text-sm text-muted-foreground">
          Depois você adiciona outros tamanhos, cada um com o seu preço.
        </p>
        <SizeFields value={size} onChange={setSize} error={priceError} />
      </section>
      <label
        htmlFor="new-product-options"
        className="flex cursor-pointer items-start gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/5"
      >
        <Checkbox
          id="new-product-options"
          checked={withOptions}
          onCheckedChange={(v) => setWithOptions(v === true)}
          className="mt-0.5 size-5"
        />
        <span className="text-sm">
          <span className="block font-semibold">Criar opções sugeridas</span>
          <span className="text-muted-foreground">
            Cor do arame, contracapa, miolo
            {details.kind === "agenda" || details.kind === "planner"
              ? " e calendário"
              : ""}
            . Você edita tudo depois.
          </span>
        </span>
      </label>
      <Button
        className="h-12 rounded-xl text-base font-semibold"
        onClick={submit}
        disabled={pending}
      >
        {pending ? "Criando..." : "Criar produto"}
      </Button>
    </div>
  );
}
