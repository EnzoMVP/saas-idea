"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";

/**
 * Num endereço dentro de uma loja (ex.: produto que saiu do ar), oferece voltar à página da loja.
 * Na própria página da loja (loja inexistente) não mostra nada.
 */
export function StoreBackLink() {
  const parts = (usePathname() ?? "").split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return (
    <Link
      href={`/${parts[0]}`}
      className={cn(buttonVariants(), "h-12 rounded-xl text-[15px]")}
    >
      Ver os produtos da loja
    </Link>
  );
}
