import type { MetadataRoute } from "next";
import { absoluteUrl, PUBLIC_ROUTES } from "@/components/marketing/site";

/** Só landing e páginas jurídicas. Nunca listar lojas (não é marketplace — spec §4.1). */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: absoluteUrl(route.path),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
