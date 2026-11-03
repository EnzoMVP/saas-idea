import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND_NAME } from "@/lib/brand";

/** Página de estado (não encontrado, erro): mesma cara em toda a plataforma, pensada para 360px. */
export function StatusPage({
  icon: Icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-[oklch(0.985_0.004_40)] px-6 pt-24 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-7" />
      </div>
      <h1 className="mt-6 text-xl font-semibold text-balance">{title}</h1>
      <div className="mt-2 max-w-sm text-[15px] leading-relaxed text-pretty text-muted-foreground">
        {children}
      </div>
      {actions ? (
        <div className="mt-8 flex w-full max-w-xs flex-col gap-2">
          {actions}
        </div>
      ) : null}
      <footer className="mt-auto pt-10 pb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          Feito com <span className="font-semibold">{BRAND_NAME}</span>
        </Link>
      </footer>
    </main>
  );
}
