"use client";

import {
  BarChart3,
  Contact,
  CreditCard,
  Gift,
  Store,
  Ticket,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Números", icon: BarChart3, exact: true },
  { href: "/admin/lojas", label: "Lojas", icon: Store, exact: false },
  {
    href: "/admin/pagamentos",
    label: "Pagamentos",
    icon: CreditCard,
    exact: false,
  },
  { href: "/admin/cupons", label: "Cupons", icon: Ticket, exact: false },
  { href: "/admin/convites", label: "Convites", icon: Gift, exact: false },
  { href: "/admin/contatos", label: "Contatos", icon: Contact, exact: false },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="-mx-1 overflow-x-auto">
      <ul className="flex gap-1 px-1">
        {ITEMS.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <item.icon className="size-4" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
