import { BookOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatBRL } from "@/lib/storefront/format";
import type { ProductCardView } from "@/lib/storefront/types";

export function ProductCard({
  product,
  href,
  priority,
}: {
  product: ProductCardView;
  href: string;
  priority?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/5 shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.12)] transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]"
    >
      <div className="relative bg-gradient-to-b from-accent/60 to-muted p-4">
        <div
          className="relative mx-auto w-[78%] overflow-hidden rounded-[6px] bg-muted shadow-[6px_8px_18px_-6px_rgba(0,0,0,.35)] transition group-hover:scale-[1.02]"
          style={{ aspectRatio: product.aspect }}
        >
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt={product.name}
              fill
              unoptimized
              priority={priority}
              loading={priority ? undefined : "lazy"}
              sizes="(min-width: 768px) 25vw, 45vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <BookOpen className="size-8" />
            </div>
          )}
          <div
            aria-hidden
            className="absolute inset-y-0 left-1 w-1.5 bg-[repeating-linear-gradient(180deg,rgba(255,255,255,.9)_0_3px,transparent_3px_7px)] opacity-80"
          />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-3.5">
        <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold">
          {product.name}
        </h3>
        {product.minPriceCents !== null && (
          <p className="text-sm text-muted-foreground">
            {product.sizesCount > 1 ? "a partir de " : ""}
            <span className="font-semibold text-foreground">
              {formatBRL(product.minPriceCents)}
            </span>
          </p>
        )}
      </div>
    </Link>
  );
}
