"use client";
// Etapa 2: primeiro produto a partir de um preset; só confirma e põe preço.
import { ArrowRightIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { createProduct } from "@/app/painel/produtos/actions";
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

export function FirstProductForm() {
  const router = useRouter();
  const [details, setDetails] = useState<ProductDetailsDraft>({
    kind: "agenda",
    name: suggestedProductName("agenda"),
    description: "",
  });
  const [size, setSize] = useState<SizeDraft>(() =>
    newSizeDraft("a5", "hard_wrap"),
  );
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
    const result = await createProduct({
      details: { ...details, description: null },
      size: input.input,
    });
    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    toast.success("Produto criado!");
    router.push("/painel/comecar?passo=3");
    router.refresh();
  }

  return (
    <div className="grid gap-6">
      <FormError message={error} />
      <ProductDetailsFields value={details} onChange={setDetails} />
      <SizeFields value={size} onChange={setSize} error={priceError} />
      <p className="text-xs text-muted-foreground">
        Depois você pode adicionar outros tamanhos (cada um com seu preço e tipo
        de capa) em Produtos.
      </p>
      <Button
        className="h-12 rounded-xl text-base font-semibold"
        onClick={submit}
        disabled={pending}
      >
        {pending ? "Salvando..." : "Salvar produto"}
        <ArrowRightIcon />
      </Button>
    </div>
  );
}
