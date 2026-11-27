import { BookOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { FontOption } from "@/components/editor";
import { formatBRL } from "@/lib/storefront/format";
import type { ProductCardView } from "@/lib/storefront/types";
import { ModelMockup } from "./model-mockup";

export function ProductCard({
  product,
  href,
  fonts,
  priority,
}: {
  product: ProductCardView;
  href: string;
  /** Com fontes e `product.mockup`, mostra o mini 3D do primeiro modelo (capa, textos e arame). */
  fonts?: FontOption[];
  priority?: boolean;
}) {
  const mockup = fonts && product.mockup;
  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/5 shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.12)] transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]"
    >
      {product.isPhoto && product.imageUrl ? (
        // Foto do produto: preenche toda a área da imagem do card.
        <div className="relative aspect-[4/5] overflow-hidden bg-muted">
          <Image
            src={product.imageUrl}
            alt={product.name}
            fill
            unoptimized
            priority={priority}
            loading={priority ? undefined : "lazy"}
            sizes="(min-width: 768px) 25vw, 45vw"
            className="object-cover transition group-hover:scale-[1.02]"
          />
        </div>
      ) : mockup ? (
        <div className="relative aspect-[4/5] bg-[radial-gradient(120%_90%_at_50%_15%,#fff_0%,oklch(0.95_0.012_40)_70%)]">
          <ModelMockup
            mockup={mockup}
            fonts={fonts}
            thumbUrl={product.imageUrl ?? undefined}
            className="absolute inset-0 px-[10%] pt-[6%] pb-[12%]"
          />
        </div>
      ) : (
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
      )}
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
