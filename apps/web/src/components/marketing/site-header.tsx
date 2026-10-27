import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { ctaClass } from "./primitives";
import { LOGIN_HREF, SIGNUP_HREF } from "./site";

const NAV = [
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
                  className="rounded-full px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link
          href={LOGIN_HREF}
          className="rounded-full px-3 py-2 text-sm font-medium text-foreground/80 hover:text-foreground"
        >
          Entrar
        </Link>
        <Link href={SIGNUP_HREF} className={cn(ctaClass("sm"))}>
          <span>
            Criar loja<span className="hidden sm:inline"> grátis</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
