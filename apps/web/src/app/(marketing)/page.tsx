import { CREDIT_PACKS } from "@capaki/domain";
import type { Metadata } from "next";
import { CustomerStudio } from "@/components/marketing/customer-studio";
import { Faq, faqItems } from "@/components/marketing/faq";
import { JsonLd } from "@/components/marketing/json-ld";
import { Pricing } from "@/components/marketing/pricing";
import { SavingsCalculator } from "@/components/marketing/savings-calculator";
import { Benefits, FinalCta, Hero } from "@/components/marketing/sections";
import { absoluteUrl, socialMetadata } from "@/components/marketing/site";
import { StoreTutorial } from "@/components/marketing/store-tutorial";
import { BRAND_NAME } from "@/lib/brand";

const TITLE = `${BRAND_NAME}: sua cliente monta o produto, você só imprime`;
const DESCRIPTION =
  "Loja online de papelaria personalizada: a cliente monta a agenda, o caderno ou o planner pelo seu link, com capa, tamanho e opções, e você recebe o PDF pronto para imprimir. Sem mensalidade.";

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
      <Hero />
      <CustomerStudio />
      <StoreTutorial />
      <Benefits />
      <SavingsCalculator />
      <Pricing />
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
