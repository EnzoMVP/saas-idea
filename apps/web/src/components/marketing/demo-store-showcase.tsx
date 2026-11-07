// Vitrine da loja de demonstração da Capricha na landing (spec §4.8): produtos de verdade, em 3D, que levam à
// loja demo. Lá a vendedora mexe como a cliente dela mexeria; no fim do pedido, "Quero minha loja assim".
// Sem a loja configurada (ou sem banco no build), mostra o estúdio ilustrativo de antes.
import { ArrowRight, ImagePlus, LayoutTemplate, Store } from "lucide-react";
import Link from "next/link";
import { ProductCard } from "@/components/storefront/product-card";
import { listFontsForStore } from "@/lib/fonts/server";
import { getStoreProducts } from "@/lib/storefront/catalog";
import { DEMO_SIGNUP_HREF, DEMO_STORE_SLUG } from "@/lib/storefront/demo";
import { resolveStore } from "@/lib/storefront/store";
import { CustomerStudio } from "./customer-studio";
import { ctaClass } from "./primitives";

const MAX_PRODUCTS = 4;

async function loadDemo() {
  if (!DEMO_STORE_SLUG) return null;
  try {
    const r = await resolveStore(DEMO_STORE_SLUG);
    if (r.kind !== "active") return null;
    const [products, fonts] = await Promise.all([
      getStoreProducts(r.store.id),
      listFontsForStore(r.store.id),
    ]);
    if (products.length === 0) return null;
    return {
      slug: r.store.slug,
      products: products.slice(0, MAX_PRODUCTS),
      fonts,
    };
  } catch (err) {
    console.error("[landing] loja de demonstração indisponível", err);
    return null;
  }
}

const PATHS = [
  {
    icon: LayoutTemplate,
    title: "Modelo pronto",
    text: "Ela parte de um modelo seu e troca o nome, a fonte, a cor do arame...",
  },
  {
    icon: ImagePlus,
    title: "Faça você mesmo",
    text: "Ela monta do zero com qualquer capa sua ou com a foto dela.",
  },
];

export async function DemoStoreShowcase() {
  const demo = await loadDemo();
  if (!demo) return <CustomerStudio />;
  const storeHref = `/${demo.slug}`;

  return (
    <section
      id="loja-demo"
      aria-labelledby="loja-demo-title"
      className="scroll-mt-16 border-y border-border/70 bg-[var(--paper)] py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
        <div className="flex flex-col gap-6">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary uppercase">
            <Store className="size-3.5" aria-hidden="true" />
            Loja de demonstração
          </span>
          <h2
            id="loja-demo-title"
            className="font-display text-4xl leading-[1.05] font-medium tracking-tight text-balance sm:text-5xl"
          >
            Entre na loja como a{" "}
            <span className="text-primary italic">sua cliente</span> entraria.
          </h2>
          <p className="max-w-prose text-pretty leading-relaxed text-muted-foreground sm:text-lg">
            Esta é a loja da Capricha: produtos, capas e modelos de verdade.
            Escolha um produto, personalize e veja em 3D. Só o pedido não é
            enviado: no lugar dele, você cria a sua.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {PATHS.map((p) => (
              <li
                key={p.title}
                className="flex gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/5"
              >
                <p.icon
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="text-sm">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="text-muted-foreground">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href={storeHref} className={ctaClass("lg")}>
              Abrir a loja de demonstração
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href={DEMO_SIGNUP_HREF} className={ctaClass("lg", "outline")}>
              Quero minha loja assim
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {demo.products.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              href={`${storeHref}/${p.id}`}
              fonts={demo.fonts}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
