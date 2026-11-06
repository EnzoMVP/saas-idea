import { cn } from "cn";
import { ArrowLeftIcon, PackageIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { loadMaterials } from "@/lib/panel/materials-server";
import { MaterialsProductForm } from "./materials-product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  const { store } = await requireSeller();
  const materials = await loadMaterials(store.id);
  // Produto só a partir dos materiais (§6.4.1): precisa de pelo menos um tamanho e um tipo de capa.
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
        <div data-tour="product-form">
          <MaterialsProductForm materials={materials} />
        </div>
      ) : (
        <div className="grid gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <PackageIcon className="size-5" />
          </span>
          <div>
            <p className="font-semibold">Cadastre seus materiais primeiro</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Os produtos são montados só com os materiais que você tem. Para
              criar um, cadastre pelo menos um tamanho e um tipo de capa em
              “Meus materiais”; depois é só marcar o que o produto leva.
            </p>
          </div>
          <Link
            href="/painel/materiais"
            className={cn(
              buttonVariants(),
              "h-12 rounded-xl text-base font-semibold",
            )}
          >
            Ir para Meus materiais
          </Link>
        </div>
      )}
    </div>
  );
}
