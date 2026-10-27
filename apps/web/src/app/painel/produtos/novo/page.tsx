import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireSeller } from "@/lib/auth/session";
import { NewProductForm } from "./new-product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  await requireSeller();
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
      <NewProductForm />
    </div>
  );
}
