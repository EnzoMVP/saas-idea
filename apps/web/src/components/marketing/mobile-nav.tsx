"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * Menu do celular (<details>, funciona sem JS). Com JS, fecha ao tocar num link, ao tocar fora e
 * no Esc, para não ficar aberto por cima da seção para onde a página rolou.
 */
export function MobileNav({
  items,
}: {
  items: readonly { href: string; label: string }[];
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const close = () => {
      details.open = false;
    };
    const onPointer = (e: PointerEvent) => {
      if (details.open && !details.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && details.open) {
        close();
        details.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className="group relative lg:hidden">
      <summary
        aria-label="Menu"
        className="grid size-11 cursor-pointer list-none place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-primary [&::-webkit-details-marker]:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </summary>
      <nav
        aria-label="Seções"
        className="absolute top-full right-0 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-2 shadow-[0_20px_40px_-20px_oklch(0.3_0.06_15/0.45)]"
      >
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => {
                  if (ref.current) ref.current.open = false;
                }}
                className="flex h-11 items-center rounded-xl px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-primary"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
