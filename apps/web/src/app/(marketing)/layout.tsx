import type { Metadata } from "next";
import { Fraunces } from "next/font/google";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { APP_URL } from "@/lib/brand";
import "./marketing.css";

// Só "latin" é pré-carregado (cobre o português: ã, ç, é…). Os outros alfabetos continuam no CSS
// com unicode-range e só baixam se a página usar um caractere deles.
const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "opsz"],
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
};

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <div
      className={`marketing ${display.variable} flex min-h-full flex-1 flex-col`}
    >
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:shadow"
      >
        Pular para o conteúdo
      </a>
      <SiteHeader />
      <main id="conteudo" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
