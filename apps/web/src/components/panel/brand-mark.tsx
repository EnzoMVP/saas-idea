import { cn } from "cn";
import { BrandIcon } from "@/components/brand/brand-icon";
import { BRAND_NAME } from "@/lib/brand";

/** Marca Capricha no painel e no login: ícone do caderno + assinatura. */
export function BrandMark({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandIcon className="size-9" />
      {compact ? null : (
        <span className="font-[family-name:var(--font-brand)] leading-none font-semibold tracking-[-0.005em] text-[#bd455c] italic text-[1.7rem]">
          {BRAND_NAME}
        </span>
      )}
    </span>
  );
}
