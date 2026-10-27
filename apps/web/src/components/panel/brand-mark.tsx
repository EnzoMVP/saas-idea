import { cn } from "cn";
import { BookHeartIcon } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";

/** Logo provisório: ícone + nome da plataforma. */
export function BrandMark({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-bold tracking-tight",
        className,
      )}
    >
      <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <BookHeartIcon className="size-4.5" />
      </span>
      {compact ? null : <span className="text-lg">{BRAND_NAME}</span>}
    </span>
  );
}
