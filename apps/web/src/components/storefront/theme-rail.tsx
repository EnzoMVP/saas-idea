import { LayoutGrid } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ThemeTileView } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/** Temas dos modelos prontos como blocos com miniatura ("Flores", "Ursinhos"...), rolagem lateral. */
export function ThemeRail({
  themes,
  activeId,
  total,
  hrefFor,
}: {
  themes: ThemeTileView[];
  activeId: string | null;
  total: number;
  hrefFor: (themeId: string | null) => string;
}) {
  const tiles = [
    { id: null, name: "Todos", count: total, thumbUrl: null },
    ...themes,
  ];
  return (
    <nav
      aria-label="Temas"
      className="-mx-4 mt-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pt-1 pb-2 [scrollbar-width:none]"
    >
      {tiles.map((t) => {
        const active = t.id === activeId;
        return (
          <Link
            key={t.id ?? "all"}
            href={hrefFor(t.id)}
            scroll={false}
            replace
            aria-current={active ? "page" : undefined}
            className="group w-[78px] shrink-0 snap-start text-center outline-none"
          >
            <span
              className={cn(
                "relative mx-auto flex size-[70px] items-center justify-center overflow-hidden rounded-2xl bg-muted ring-offset-2 ring-offset-[oklch(0.985_0.004_40)] transition group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-primary",
                active
                  ? "ring-2 ring-primary"
                  : "ring-1 ring-foreground/10 group-hover:ring-foreground/25",
              )}
            >
              {t.thumbUrl ? (
                <Image
                  src={t.thumbUrl}
                  alt=""
                  fill
                  unoptimized
                  loading="lazy"
                  sizes="70px"
                  className="object-cover"
                />
              ) : (
                <span className="flex size-full items-center justify-center bg-gradient-to-br from-primary/15 to-accent text-primary">
                  <LayoutGrid className="size-6" />
                </span>
              )}
            </span>
            <span
              className={cn(
                "mt-1.5 block truncate text-[13px] leading-tight",
                active
                  ? "font-semibold text-foreground"
                  : "font-medium text-foreground/80",
              )}
            >
              {t.name}
            </span>
            <span className="block text-[11px] leading-tight text-muted-foreground">
              {t.count}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
