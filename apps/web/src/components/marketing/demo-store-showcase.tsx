// Chamada para a loja de demonstração da Capricha (spec §4.8): lá a vendedora mexe como a cliente dela mexeria;
// no fim do pedido, "Quero minha loja assim". Sem a loja configurada, mostra o estúdio ilustrativo de antes.
import { ArrowRight, Store } from "lucide-react";
import Link from "next/link";
import { CustomerStudio } from "./customer-studio";
import { ctaClass } from "./primitives";
import { DEMO_STORE_HREF } from "./site";

export function DemoStoreShowcase() {
  if (!DEMO_STORE_HREF) return <CustomerStudio />;

  return (
    <section
      id="loja-demo"
      aria-labelledby="loja-demo-title"
      className="scroll-mt-16 border-y border-border/70 bg-[var(--paper)] py-16 sm:py-24"
    >
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 text-center sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary uppercase">
          <Store className="size-3.5" aria-hidden="true" />
          Loja de demonstração
        </span>
        <h2
          id="loja-demo-title"
          className="font-display text-4xl leading-[1.05] font-medium tracking-tight text-balance sm:text-6xl"
        >
          Entre na loja como a{" "}
          <span className="text-primary italic">sua cliente</span> entraria.
        </h2>
        <p className="max-w-prose text-pretty leading-relaxed text-muted-foreground sm:text-lg">
          Esta é a loja da Capricha: produtos, capas e modelos de verdade.
          Escolha um produto, personalize e veja em 3D. Só o pedido não é
          enviado: no lugar dele, você cria a sua.
        </p>
        <Link href={DEMO_STORE_HREF} className={ctaClass("lg")}>
          Abrir a loja de demonstração
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
