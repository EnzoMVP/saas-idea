import { cn } from "cn";
import Image from "next/image";
import { BRAND_NAME } from "@/lib/brand";

/** Marca Capricha no painel e no login: ícone do caderno + logo (recortes da identidade visual). */
export function BrandMark({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Image
        src="/brand/capricha-icone.png"
        alt={compact ? BRAND_NAME : ""}
        width={132}
        height={187}
        className="h-9 w-auto shrink-0"
      />
      {compact ? null : (
        <Image
          src="/brand/capricha-logo.png"
          alt={BRAND_NAME}
          width={442}
          height={151}
          className="h-9 w-auto"
        />
      )}
    </span>
  );
}
