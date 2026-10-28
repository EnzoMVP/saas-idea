import { Menu } from "lucide-react";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { ctaClass } from "./primitives";
import { LOGIN_HREF, SIGNUP_HREF } from "./site";

const NAV = [
  { href: "/#para-a-cliente", label: "Para a cliente" },
  { href: "/#como-funciona", label: "Como funciona" },
  { href: "/#calculadora", label: "Calculadora" },
  { href: "/#precos", label: "Preços" },
  { href: "/#duvidas", label: "Dúvidas" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label={`${BRAND_NAME}: início`} className="mr-auto">
          <Logo brand={BRAND_NAME} />
        </Link>
        <nav aria-label="Seções" className="hidden lg:block">
          <ul className="flex items-center gap-1 text-sm">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex h-11 items-center rounded-full px-3 text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-primary"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link
          href={LOGIN_HREF}
          className="inline-flex h-11 items-center rounded-full px-3 text-sm font-medium text-foreground/80 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-primary"
        >
          Entrar
        </Link>
        <Link href={SIGNUP_HREF} className={cn(ctaClass("sm"), "h-11")}>
          <span>
            Criar loja<span className="hidden sm:inline"> grátis</span>
          </span>
        </Link>
        <details className="group relative lg:hidden">
          <summary
            aria-label="Seções da página"
            className="grid size-11 cursor-pointer list-none place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-primary [&::-webkit-details-marker]:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </summary>
          <nav
            aria-label="Seções"
            className="absolute top-full right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-[0_20px_40px_-20px_oklch(0.3_0.06_15/0.45)]"
          >
            <ul className="flex flex-col">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="flex h-11 items-center rounded-xl px-3 text-sm font-medium hover:bg-muted"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </details>
      </div>
    </header>
  );
}
