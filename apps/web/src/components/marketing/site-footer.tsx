import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { Logo } from "./logo";
import { CREATE_STORE_HREF, LOGIN_HREF } from "./site";

const COLUMNS = [
  {
    title: "Produto",
    links: [
      { href: "/#precos", label: "Preços" },
      { href: "/#como-funciona", label: "Como funciona" },
      { href: "/#duvidas", label: "Dúvidas frequentes" },
    ],
  },
  {
    title: "Sua conta",
    links: [
      { href: CREATE_STORE_HREF, label: "Criar minha loja" },
      { href: LOGIN_HREF, label: "Entrar" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/termos", label: "Termos de Uso" },
      { href: "/privacidade", label: "Política de Privacidade" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 bg-muted/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="flex flex-col gap-3">
          <Logo brand={BRAND_NAME} withIcon />
          <p className="max-w-xs text-sm text-muted-foreground">
            Loja de produtos personalizados para quem vende agenda, caderno e
            planner. Chega de refazer capa: você só imprime.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="mb-3 text-sm font-semibold">{col.title}</h2>
            <ul className="flex flex-col text-sm text-muted-foreground">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    // Rodapé: só carrega a página ao tocar (poupa os dados de quem só lê).
                    prefetch={
                      link.href === CREATE_STORE_HREF ? undefined : false
                    }
                    className="inline-flex min-h-11 items-center hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-border/70">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} {BRAND_NAME}. Feito no Brasil para
          papelarias de todos os tamanhos.
        </p>
      </div>
    </footer>
  );
}
