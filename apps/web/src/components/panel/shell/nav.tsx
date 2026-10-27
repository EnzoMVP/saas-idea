"use client";
// Navegação do painel: barra lateral (computador) e abas inferiores (celular). Lê PANEL_NAV.
import { cn } from "cn";
import {
  BookOpenIcon,
  CoinsIcon,
  HomeIcon,
  ImagesIcon,
  InboxIcon,
  type LucideIcon,
  StoreIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PANEL_NAV } from "@/app/painel/nav";

type NavIcon = (typeof PANEL_NAV)[number]["icon"];

const ICONS: Record<NavIcon, LucideIcon> = {
  home: HomeIcon,
  inbox: InboxIcon,
  book: BookOpenIcon,
  images: ImagesIcon,
  coins: CoinsIcon,
  store: StoreIcon,
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/painel")
    return pathname === "/painel" || pathname.startsWith("/painel/comecar");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Selo numérico por rota (ex.: pedidos novos). */
export type NavBadges = Partial<Record<string, number>>;

export function SidebarNav({ badges = {} }: { badges?: NavBadges }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Painel" className="grid gap-1">
      {PANEL_NAV.map((item) => {
        const Icon = ICONS[item.icon];
        const active = isActive(pathname, item.href);
        const badge = badges[item.href];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground/75 transition-colors hover:bg-accent hover:text-accent-foreground",
              active &&
                "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
            )}
          >
            <Icon className="size-5" />
            <span className="flex-1">{item.label}</span>
            {badge ? (
              <span className="min-w-6 rounded-full bg-primary px-1.5 py-0.5 text-center text-xs font-semibold text-primary-foreground">
                {badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomTabs({ badges = {} }: { badges?: NavBadges }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Painel"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/85 md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-6">
        {PANEL_NAV.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(pathname, item.href);
          const badge = badges[item.href];
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-[10.5px] leading-none font-medium text-muted-foreground",
                  active && "text-primary",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    active && "bg-primary/12",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="max-w-full truncate px-0.5">
                  {item.label.replace("Minha loja", "Loja")}
                </span>
                {badge ? (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-4.5 rounded-full bg-primary px-1 text-center text-[10px] leading-4.5 font-semibold text-primary-foreground">
                    {badge > 99 ? "99+" : badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
