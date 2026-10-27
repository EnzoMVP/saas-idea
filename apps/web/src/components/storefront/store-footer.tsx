import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";

export function StoreFooter() {
  return (
    <footer className="mt-auto px-4 pt-10 pb-8 text-center">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        Feito com <span className="font-semibold">{BRAND_NAME}</span>
      </Link>
    </footer>
  );
}
