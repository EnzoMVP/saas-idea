import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/components/marketing/site";
import { IS_INDEXABLE_SITE } from "@/lib/brand";

/**
 * Indexa só a landing e o jurídico. Lojas (/{slug}) não são bloqueadas aqui (o caminho é livre),
 * mas também nunca entram no sitemap; áreas privadas ficam fora do rastreamento.
 */
export default function robots(): MetadataRoute.Robots {
  // Ambiente de teste e local: nada indexado.
  if (!IS_INDEXABLE_SITE) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/painel",
        "/api/",
        "/pedido/",
        "/entrar",
        "/cadastro",
        "/comecar",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
