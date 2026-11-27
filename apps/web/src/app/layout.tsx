import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { LazyToaster } from "@/components/ui/lazy-toaster";
import { APP_URL, BRAND_NAME, IS_INDEXABLE_SITE } from "@/lib/brand";
import "./globals.css";

// Só "latin" é pré-carregado (cobre o português); latin-ext baixa sob demanda pelo unicode-range.
const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Imagens de compartilhamento (loja /[slug]) com URL absoluta do site.
  metadataBase: new URL(APP_URL),
  // Ambiente de teste e local: fora do Google.
  ...(IS_INDEXABLE_SITE ? {} : { robots: { index: false, follow: false } }),
  title: {
    default: `${BRAND_NAME} · papelaria personalizada pronta para imprimir`,
    template: `%s · ${BRAND_NAME}`,
  },
  description:
    "Para quem vende papelaria personalizada: você manda o link da sua loja e o pedido chega com a arte pronta e o PDF no tamanho certo. Chega de refazer capa e de montar pedido no WhatsApp.",
  // O painel de cada loja troca pelo dela (nome e foto no ícone da tela inicial).
  manifest: "/pwa/manifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
        <LazyToaster position="top-center" richColors />
      </body>
    </html>
  );
}
