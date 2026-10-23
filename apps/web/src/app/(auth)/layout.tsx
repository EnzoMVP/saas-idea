import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/panel/brand-mark";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col bg-[radial-gradient(120%_60%_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_70%)]">
      <header className="flex justify-center px-4 pt-8 pb-4">
        <Link href="/" aria-label="Página inicial">
          <BrandMark />
        </Link>
      </header>
      <main className="flex flex-1 justify-center px-4 pb-10">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
