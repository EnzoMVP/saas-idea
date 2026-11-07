import { CREDIT_PACKS } from "@capaki/domain";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoStoreShowcase } from "@/components/marketing/demo-store-showcase";
import { Faq, faqItems } from "@/components/marketing/faq";
import { JsonLd } from "@/components/marketing/json-ld";
import { Pain } from "@/components/marketing/pain";
import { Pricing } from "@/components/marketing/pricing";
import { Benefits, FinalCta, Hero } from "@/components/marketing/sections";
import { absoluteUrl, socialMetadata } from "@/components/marketing/site";
import { StoreTutorial } from "@/components/marketing/store-tutorial";
import { BRAND_NAME } from "@/lib/brand";

const TITLE = `${BRAND_NAME}: chega de refazer capa, você só imprime`;
const DESCRIPTION =
  "Para quem vende papelaria personalizada: chega de montar cada pedido no WhatsApp e refazer capa. Você manda o link da sua loja e o pedido chega com a arte pronta e o PDF no tamanho certo. Sem mensalidade.";

// Estática, refeita a cada 10 min: a vitrine da loja demo (§4.8) acompanha os produtos dela e aparece
// mesmo quando o build roda sem banco.
export const revalidate = 600;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  ...socialMetadata(TITLE, DESCRIPTION, "/"),
};

export default function LandingPage() {
  const faq = faqItems(BRAND_NAME);
  const prices = CREDIT_PACKS.map((p) => p.priceCents / 100);

  return (
    <>
      {/* Cada seção interativa em seu Suspense: o React hidrata uma de cada vez, cedendo a vez
          ao navegador entre elas, em vez de uma tarefa única longa (e prioriza a que for tocada). */}
      <Suspense>
        <Hero />
      </Suspense>
      {/* Logo depois do hero: a dor que o produto resolve (conversa longa, capa refeita). */}
      <Pain />
      {/* Loja de demonstração da Capricha (§4.8): produtos de verdade; sem ela, o estúdio ilustrativo. */}
      <Suspense>
        <DemoStoreShowcase />
      </Suspense>
      <Benefits />
      <Suspense>
        <Pricing />
      </Suspense>
      {/* Logo depois dos pacotes e da calculadora: como a loja funciona, depois da compra. */}
      <Suspense>
        <StoreTutorial />
      </Suspense>
      <Faq items={faq} />
      <FinalCta />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "SoftwareApplication",
              name: BRAND_NAME,
              url: absoluteUrl("/"),
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web",
              inLanguage: "pt-BR",
              description: DESCRIPTION,
              offers: {
                "@type": "AggregateOffer",
                priceCurrency: "BRL",
                lowPrice: Math.min(...prices),
                highPrice: Math.max(...prices),
                offerCount: prices.length,
              },
            },
            {
              "@type": "FAQPage",
              mainEntity: faq.map((item) => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
              })),
            },
          ],
        }}
      />
    </>
  );
}
