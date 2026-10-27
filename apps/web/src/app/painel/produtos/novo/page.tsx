import { ArrowLeftIcon, PackageIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireSeller } from "@/lib/auth/session";
import { loadMaterials } from "@/lib/panel/materials-server";
import { MaterialsProductForm } from "./materials-product-form";
import { NewProductForm } from "./new-product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  const { store } = await requireSeller();
  const materials = await loadMaterials(store.id);
  // Com tamanho e tipo de capa cadastrados, o produto é montado em cima dos materiais.
  const fromMaterials =
    materials.some((m) => m.kind === "size") &&
    materials.some((m) => m.kind === "cover_type");
  return (
    <div className="mx-auto grid max-w-2xl grid-cols-1 gap-5">
      <Link
        href="/painel/produtos"
        className="inline-flex h-10 items-center gap-1 justify-self-start text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        Produtos
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">Novo produto</h1>
      {fromMaterials ? (
        <MaterialsProductForm materials={materials} />
      ) : (
        <>
          <Link
            href="/painel/produtos/materiais"
            className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm hover:bg-primary/10"
          >
            <PackageIcon className="mt-0.5 size-5 shrink-0 text-primary" />
            <span>
              <span className="block font-semibold">
                Dica: cadastre seus materiais primeiro
              </span>
              <span className="text-muted-foreground">
                Com seus tamanhos, tipos de capa, arames e cores em "Meus
                materiais", criar um produto vira só marcar o que ele leva.
              </span>
            </span>
          </Link>
          <NewProductForm />
        </>
      )}
    </div>
  );
}
