"use client";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { moveProduct } from "./actions";

/** Subir/descer (toque) em vez de arrastar: mais fácil no celular. */
export function ProductOrderButtons({
  productId,
  first,
  last,
}: {
  productId: string;
  first: boolean;
  last: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <span className="flex shrink-0 flex-col">
      <Button
        variant="ghost"
        size="icon"
        className="size-9"
        aria-label="Subir"
        disabled={first || pending}
        onClick={() => start(() => void moveProduct(productId, -1))}
      >
        <ChevronUpIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-9"
        aria-label="Descer"
        disabled={last || pending}
        onClick={() => start(() => void moveProduct(productId, 1))}
      >
        <ChevronDownIcon />
      </Button>
    </span>
  );
}
