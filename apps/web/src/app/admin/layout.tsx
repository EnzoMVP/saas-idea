import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { assertAdmin } from "@/lib/admin/guard";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: { default: "Admin", template: `%s · Admin ${BRAND_NAME}` },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await assertAdmin();
  return (
    <div className="flex min-h-full flex-1 flex-col bg-muted/40">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-3 pb-2 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/admin"
              className="flex items-center gap-2 font-semibold"
            >
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              {BRAND_NAME} <span className="text-muted-foreground">admin</span>
            </Link>
            <span className="truncate text-xs text-muted-foreground">
              {admin.email}
            </span>
          </div>
          <AdminNav />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
