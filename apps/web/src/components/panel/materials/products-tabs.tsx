// Abas do topo de Produtos: a lista de produtos e os materiais com que eles são montados.
import { cn } from "cn";
import Link from "next/link";

const TABS = [
  { href: "/painel/produtos", label: "Produtos" },
  { href: "/painel/produtos/materiais", label: "Meus materiais" },
] as const;

export function ProductsTabs({
  current,
}: {
  current: (typeof TABS)[number]["href"];
}) {
  return (
    <nav
      aria-label="Produtos"
      className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 sm:inline-grid sm:justify-self-start"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={cn(
            "flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
            tab.href === current && "bg-background text-foreground shadow-sm",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
