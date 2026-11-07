"use client";
// Navegação do painel: barra lateral (computador) e abas inferiores + "Mais" (celular). Lê PANEL_NAV.
import { cn } from "cn";
import {
  BookOpenIcon,
  ChevronRightIcon,
  CoinsIcon,
  EllipsisIcon,
  HomeIcon,
  ImagesIcon,
  InboxIcon,
  type LucideIcon,
  StoreIcon,
  SwatchBookIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PANEL_NAV, type PanelNavItem } from "@/app/painel/nav";
import { RestartTourItem } from "@/components/panel/shell/help-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const ICONS: Record<PanelNavItem["icon"], LucideIcon> = {
  home: HomeIcon,
  inbox: InboxIcon,
  book: BookOpenIcon,
  swatches: SwatchBookIcon,
  images: ImagesIcon,
  coins: CoinsIcon,
  store: StoreIcon,
};

/** Âncora do tutorial guiado (`data-tour`): "nav-inicio", "nav-materiais", "nav-loja"... */
function tourId(href: string): string {
  return `nav-${href.split("/")[2] ?? "inicio"}`;
}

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
            data-tour={tourId(item.href)}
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

const TAB_CLASS =
  "relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[10.5px] leading-none font-medium text-muted-foreground";

function TabIcon({
  icon: Icon,
  active,
}: {
  icon: LucideIcon;
  active: boolean;
}) {
  return (
    <span
      className={cn(
        "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
        active && "bg-primary/12",
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

function TabBadge({ value }: { value?: number }) {
  if (!value) return null;
  return (
    <span className="absolute top-1.5 left-1/2 ml-2 min-w-4.5 rounded-full bg-primary px-1 text-center text-[10px] leading-4.5 font-semibold text-primary-foreground">
      {value > 99 ? "99+" : value}
    </span>
  );
}

export function BottomTabs({ badges = {} }: { badges?: NavBadges }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const tabs = PANEL_NAV.filter((i) => i.mobile === "tab");
  const more = PANEL_NAV.filter((i) => i.mobile === "more");
  const moreActive = more.some((i) => isActive(pathname, i.href));
  const moreBadge = more.reduce((n, i) => n + (badges[i.href] ?? 0), 0);

  return (
    <nav
      aria-label="Painel"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/85 md:hidden"
    >
      <ul
        className="mx-auto grid max-w-lg"
        style={{
          gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))`,
        }}
      >
        {tabs.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                data-tour={tourId(item.href)}
                aria-current={active ? "page" : undefined}
                className={cn(TAB_CLASS, active && "text-primary")}
              >
                <TabIcon icon={ICONS[item.icon]} active={active} />
                <span className="max-w-full px-0.5">
                  {item.short ?? item.label}
                </span>
                <TabBadge value={badges[item.href]} />
              </Link>
            </li>
          );
        })}
        <li>
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <button
              type="button"
              aria-haspopup="dialog"
              data-tour="nav-more"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
              className={cn(TAB_CLASS, moreActive && "text-primary")}
            >
              <TabIcon icon={EllipsisIcon} active={moreActive} />
              <span>Mais</span>
              <TabBadge value={moreBadge} />
            </button>
            <SheetContent
              side="bottom"
              showCloseButton={false}
              className="gap-0 rounded-t-3xl pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
            >
              <SheetHeader className="pb-2">
                <span
                  aria-hidden
                  className="mx-auto mb-2 h-1 w-10 rounded-full bg-muted-foreground/25"
                />
                <SheetTitle className="text-lg font-semibold">Mais</SheetTitle>
              </SheetHeader>
              <ul className="grid gap-1 px-3">
                {more.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        data-tour={tourId(item.href)}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          "flex h-14 items-center gap-3 rounded-2xl px-3 text-base font-medium transition-colors hover:bg-muted",
                          active && "bg-primary/10 text-primary",
                        )}
                      >
                        <Icon className="size-5" />
                        <span className="flex-1">{item.label}</span>
                        {badges[item.href] ? (
                          <span className="min-w-6 rounded-full bg-primary px-1.5 py-0.5 text-center text-xs font-semibold text-primary-foreground">
                            {badges[item.href]}
                          </span>
                        ) : null}
                        <ChevronRightIcon className="size-4 text-muted-foreground" />
                      </Link>
                    </li>
                  );
                })}
                <li>
                  <RestartTourItem onDone={() => setMoreOpen(false)} />
                </li>
              </ul>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}
