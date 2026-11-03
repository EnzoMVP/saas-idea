import Image from "next/image";
import { cn } from "@/lib/utils";

/** Ícone Capricha (caderno com o "C"), recortado da identidade visual. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/capricha-icone.png"
      alt=""
      width={132}
      height={187}
      className={cn("h-9 w-auto shrink-0", className)}
    />
  );
}

/** Logo Capricha (assinatura framboesa); com `withIcon`, o caderno ao lado. */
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
      {withIcon ? <LogoMark /> : null}
      <Image
        src="/brand/capricha-logo.png"
        alt={brand}
        width={442}
        height={151}
        priority
        className="h-10 w-auto"
      />
    </span>
  );
}
