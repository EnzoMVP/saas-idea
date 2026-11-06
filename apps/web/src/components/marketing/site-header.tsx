import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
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
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 min-[400px]:gap-3 sm:px-6">
        <Link
          href="/"
          aria-label={`${BRAND_NAME}: início`}
          className="mr-auto shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-primary"
        >
          <Logo brand={BRAND_NAME} imageClassName="h-9 sm:h-10" />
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
          prefetch={false}
          className="hidden h-11 items-center rounded-full px-3 text-sm font-medium text-foreground/80 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-primary min-[400px]:inline-flex"
        >
          Entrar
        </Link>
        <Link href={SIGNUP_HREF} className={cn(ctaClass("sm"), "h-11")}>
          <span>
            Criar loja<span className="hidden sm:inline"> grátis</span>
          </span>
        </Link>
        {/* Abaixo de 400px, "Entrar" mora no menu para o cabeçalho caber sem espremer o logo. */}
        <MobileNav items={[...NAV, { href: LOGIN_HREF, label: "Entrar" }]} />
      </div>
    </header>
  );
}
