import { BrandIcon } from "@/components/brand/brand-icon";
import { cn } from "@/lib/utils";

/** Ícone Capricha (caderno com o "C"). */
export function LogoMark({ className }: { className?: string }) {
  return <BrandIcon className={className} />;
}

/** Assinatura Capricha (Cormorant Garamond itálico, framboesa); com `withIcon`, o caderno ao lado. */
export function Logo({
  brand,
  withIcon = false,
  className,
}: {
  brand: string;
  withIcon?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {withIcon ? <BrandIcon className="size-9" /> : null}
      <span className="font-[family-name:var(--font-brand)] leading-none font-semibold tracking-[-0.005em] text-[#bd455c] italic text-[2rem]">
        {brand}
      </span>
    </span>
  );
}
