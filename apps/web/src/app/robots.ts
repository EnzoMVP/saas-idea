import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/components/marketing/site";

/**
 * Indexa só a landing e o jurídico. Lojas (/{slug}) não são bloqueadas aqui (o caminho é livre),
 * mas também nunca entram no sitemap; áreas privadas ficam fora do rastreamento.
 */
export default function robots(): MetadataRoute.Robots {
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
