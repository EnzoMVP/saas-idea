import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { HeroScene } from "./hero-scene";
import { ctaClass, Scribble } from "./primitives";
import { CREATE_STORE_HREF, DEMO_STORE_HREF } from "./site";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="paper-grain relative overflow-hidden"
    >
      {/* Celular: título, texto e logo a cena (a prova) antes dos botões; o cabeçalho fixo já
          oferece "Criar loja". A partir de lg, texto e cena lado a lado. */}
      <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 pt-7 pb-12 sm:gap-8 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pt-20 lg:pb-20">
        <div className="contents lg:flex lg:flex-col lg:items-start lg:gap-6">
          <h1
            id="hero-title"
            className="font-display text-[clamp(2.15rem,10.5vw,2.6rem)] leading-[1.02] font-medium text-balance sm:text-6xl lg:text-[4.1rem]"
          >
            Sua cliente monta o produto.{" "}
            <span className="text-primary italic">
              Você <Scribble draw>só imprime.</Scribble>
            </span>
          </h1>
          <p className="max-w-xl text-pretty text-muted-foreground sm:text-lg">
            Para quem vende papelaria personalizada: crie sua loja, mande o link
            no WhatsApp ou na bio do Instagram e a cliente escolhe capa,
            tamanho, arame, miolo e o nome. Cada pedido chega em PDF, no
            gabarito certo, pronto para a impressora. Sem montar arte e sem vai
            e vem de mensagens.
          </p>
          <div className="order-1 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-self-start lg:order-none">
            <Link href={CREATE_STORE_HREF} className={ctaClass("lg")}>
              Criar minha loja
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {DEMO_STORE_HREF ? (
              <Link
                href={DEMO_STORE_HREF}
                prefetch={false}
                className={ctaClass("lg", "outline")}
              >
                Ver uma loja de exemplo
              </Link>
            ) : (
              <Link href="#como-funciona" className={ctaClass("lg", "outline")}>
                Ver como funciona
              </Link>
            )}
          </div>
          <ul className="hero-checks order-1 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground lg:order-none">
            {[
              "Sem mensalidade",
              "Crédito só ao aprovar o pedido",
              "Créditos não expiram",
            ].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <Check
                  className="size-4 text-[var(--sage-deep)]"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <HeroScene />
      </div>
    </section>
  );
}

const BENEFITS = [
  {
    title: "Chega de montar arte",
    text: "Cada pedido chega com o produto montado: capa, tamanho e opções já escolhidos. Seu tempo vai para o acabamento, não para o computador.",
  },
  {
    title: "Sem troca infinita de mensagens",
    text: "A cliente vê como vai ficar e confere nome, fonte e opções sozinha. Nada de “é com acento?” às 23h.",
  },
  {
    title: "PDF no gabarito certo",
    text: "Sangria, margem de segurança e área do arame calculadas em milímetros para cada tamanho. Imprime e corta sem surpresa.",
  },
  {
    title: "Funciona no celular",
    text: "Você e suas clientes usam pelo celular, sem instalar nada. No computador também.",
  },
  {
    title: "O pagamento é com você",
    text: "Pix, cartão ou dinheiro: você combina direto com a cliente. Não ficamos com porcentagem das suas vendas.",
  },
  {
    title: "Seus modelos são só seus",
    text: "Sua biblioteca é privada. Não existe vitrine de lojas: só chega na sua loja quem tem o seu link.",
  },
];

export function Benefits() {
  return (
    <section
      id="beneficios"
      aria-labelledby="beneficios-title"
      className="py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <h2
          id="beneficios-title"
          className="font-display text-4xl leading-[1.02] font-medium tracking-tight text-balance sm:text-6xl lg:sticky lg:top-28 lg:self-start lg:text-7xl"
        >
          Menos tela,{" "}
          <span className="block text-primary italic">mais papelaria.</span>
        </h2>
        {/* Folha do caderno: cada benefício é uma anotação, grifada ao passar. */}
        <div className="benefits-sheet relative">
          <div
            className="washi absolute -top-3 left-8 h-6 w-28 rotate-[-3deg] rounded-[2px]"
            aria-hidden="true"
          />
          <ol className="flex flex-col">
            {BENEFITS.map((b, i) => (
              <li
                key={b.title}
                className="grid grid-cols-[2.25rem_1fr] gap-x-4 border-b border-dashed border-border py-6 first:pt-2 last:border-b-0 last:pb-2 sm:grid-cols-[3rem_1fr] sm:py-7"
              >
                <span
                  className="font-display text-4xl leading-none text-primary italic sm:text-5xl"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="font-display text-xl leading-snug font-medium text-balance sm:text-2xl">
                    <span className="benefit-marker">{b.title}</span>
                  </h3>
                  <p className="max-w-prose text-pretty leading-relaxed text-muted-foreground">
                    {b.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section
      aria-labelledby="cta-final-title"
      className="px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="paper-grain relative mx-auto flex max-w-4xl flex-col items-center gap-6 overflow-hidden rounded-[2rem] border border-primary/15 bg-accent/60 px-6 py-14 text-center">
        <div className="washi absolute -top-1 left-10 h-6 w-28 rotate-[-4deg] rounded-[2px]" />
        <h2
          id="cta-final-title"
          className="font-display text-3xl leading-[1.1] font-medium text-balance sm:text-5xl"
        >
          Sua próxima agenda pode chegar{" "}
          <span className="text-primary italic">prontinha</span>.
        </h2>
        <p className="max-w-xl text-pretty text-muted-foreground sm:text-lg">
          Crie a loja agora, cadastre seus materiais e mande o link para as suas
          clientes ainda hoje.
        </p>
        <Link href={CREATE_STORE_HREF} className={ctaClass("lg")}>
          Criar minha loja
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <p className="text-xs text-muted-foreground">
          Escolha o pacote de créditos e monte sua loja logo depois do
          pagamento.
        </p>
      </div>
    </section>
  );
}
